#!/usr/bin/env bash
# Sets up AWS and GitHub for the Heatwave tracker. Safe to run again: finished steps are skipped or repeated harmlessly.
#   bash scripts/setup-aws.sh prepare you@example.com   creates the roles, WhatsApp topic, budget alarm, app and settings
#   bash scripts/setup-aws.sh deploy                    asks GitHub Actions to test and deploy main
#   bash scripts/setup-aws.sh live https://your-address turns on the evening alerts and WhatsApp messages
#   bash scripts/setup-aws.sh moderator you@example.com makes an account that can remove reports, at /team
#   bash scripts/setup-aws.sh rollback                  puts the previous version of the site back
set -euo pipefail
cd "$(dirname "$0")/.."
export AWS_REGION=eu-west-2 AWS_PAGER="" MSYS_NO_PATHCONV=1
APP=heatwave-tracker STACK=heatwave-setup REPO=Ainaganiu/elnino_tracker

step() { printf '\n== %s\n' "$1"; }
stack() {
  aws cloudformation deploy --stack-name "$STACK" --template-file infra/setup.yaml --capabilities CAPABILITY_IAM \
    --no-fail-on-empty-changeset --tags project="$APP" --parameter-overrides "$@"
}
output() { aws cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text | tr -d '\r'; }
github_environment() { # name, branch allowed to use it (none: any branch)
  if [[ -z "${2:-}" ]]; then gh api -X PUT "repos/$REPO/environments/$1" >/dev/null; return; fi
  gh api -X PUT "repos/$REPO/environments/$1" --input - >/dev/null \
    <<<'{"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}'
  if [[ "$(gh api "repos/$REPO/environments/$1/deployment-branch-policies" --jq "[.branch_policies[].name]|index(\"$2\")!=null")" != true ]]; then
    gh api -X POST "repos/$REPO/environments/$1/deployment-branch-policies" -f name="$2" >/dev/null
  fi
}
connect() { # type, name, environments and options for the first time
  local type=$1 name=$2; shift 2
  if aws amplifygen3 integration get --name "$name" >/dev/null 2>&1; then echo "$name already exists"; else aws amplifygen3 integration connect "$type" --name "$name" --app "$APP" "$@"; fi
}

case "${1:-}" in
prepare)
  [[ "${2:-}" == *@*.* ]] || { echo "Add the email address for budget warnings: bash scripts/setup-aws.sh prepare you@example.com"; exit 1; }
  step "AWS account"; aws sts get-caller-identity --query '[Account,Arn]' --output text
  step "Roles, WhatsApp topic and budget alarm"; stack BudgetEmail="$2"
  topic=$(output WhatsAppTopicArn)

  step "Amplify app"
  if aws amplifygen3 app get --app "$APP" >/dev/null 2>&1; then echo "Already exists"
  else aws amplifygen3 create --name "$APP" --role-permissions-mode full --yes; fi
  aws amplifygen3 env edit --app "$APP" --env production --role-arn "$(output AppRoleArn)" --role-permissions-mode full
  aws amplifygen3 env edit --app "$APP" --env preview --role-arn "$(output PreviewAppRoleArn)" --role-permissions-mode full

  step "Integrations: Bedrock for the assistant, SNS for WhatsApp"
  connect bedrock heatwave_ai --arn "arn:aws:bedrock:$AWS_REGION::foundation-model/amazon.nova-lite-v1:0" --env production --env preview
  connect custom heatwave_whatsapp --arn "$topic" --integ-env-var "WHATSAPP_TOPIC_ARN=$topic" --env production

  step "GitHub: main deploys to production, pull requests get a preview"
  github_environment production main
  github_environment preview

  step "App secret" # made here, sent straight to where it is needed, never shown or saved
  if gh secret list --repo "$REPO" --env production --json name --jq '.[].name' | grep -qx APP_SECRET; then echo "Already set"
  else
    openssl rand -hex 32 | tr -d '\r\n' | aws amplifygen3 var set APP_SECRET --secret --app "$APP" --env preview
    secret=$(openssl rand -hex 32)
    printf %s "$secret" | aws amplifygen3 var set APP_SECRET --secret --app "$APP" --env production
    printf %s "$secret" | gh secret set APP_SECRET --repo "$REPO" --env production
    unset secret
  fi
  gh variable set DEPLOY_ROLE_ARN --repo "$REPO" --body "$(output DeployRoleArn)"
  gh variable set PREVIEW_DEPLOY_ROLE_ARN --repo "$REPO" --body "$(output PreviewDeployRoleArn)"
  step "Ready. Next: bash scripts/setup-aws.sh deploy" ;;
deploy)
  run=$(gh run list --repo "$REPO" --workflow deploy.yml --branch main --event push --limit 1 --json databaseId --jq '.[0].databaseId' | tr -d '\r')
  gh run rerun "$run" --repo "$REPO"
  step "Testing and deploying. Follow it at https://github.com/$REPO/actions/runs/$run" ;;
live)
  [[ "${2:-}" =~ ^https://[^/]+$ ]] || { echo "Add the live address, with no slash at the end"; exit 1; }
  curl --fail --silent --show-error --output /dev/null "$2"
  gh variable set APP_URL --repo "$REPO" --body "$2"
  stack AppUrl="$2"
  step "Evening alerts are on, and WhatsApp messages will reach the app" ;;
moderator)
  [[ "${2:-}" == *@*.* ]] || { echo "Add the email address of the moderator"; exit 1; }
  # The first password is random and never shown. The person sets their own from the page.
  openssl rand -base64 24 | tr -d '\r\n' | aws amplifygen3 backend user create --app "$APP" --env production --email "$2" --email-verified
  step "Open /team on the site, type this email and choose Set or reset password" ;;
rollback)
  aws amplifygen3 rollback --app "$APP" --env production
  step "The previous version is back. Fix main before the next push, or the push will replace it" ;;
*) sed -n '2,7p' "$0"; exit 1 ;;
esac
