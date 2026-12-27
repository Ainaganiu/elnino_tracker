#!/usr/bin/env bash
# Sets up AWS and GitHub for the Heatwave tracker. Safe to run again: finished steps are skipped or repeated harmlessly.
#   bash scripts/setup-aws.sh prepare you@example.com   creates the roles, WhatsApp topic, budget alarm, app and settings
#   bash scripts/setup-aws.sh deploy                    asks GitHub Actions to test and deploy main
#   bash scripts/setup-aws.sh live https://your-address turns on the evening alerts and WhatsApp messages
#   bash scripts/setup-aws.sh moderator you@example.com makes an account that can remove reports, at /team
#   bash scripts/setup-aws.sh whatsapp                  connects the WhatsApp account linked in the AWS console
#   bash scripts/setup-aws.sh email alerts@example.com  sends the alert emails from this address, once you confirm it
#   bash scripts/setup-aws.sh rollback                  puts the previous version of the site back
#   bash scripts/setup-aws.sh usage                     shows how much of the free monthly allowance is used
#   bash scripts/setup-aws.sh end-previews              deletes the preview databases, so they stop using the allowance
set -euo pipefail
cd "$(dirname "$0")/.."
export AWS_REGION=eu-west-2 AWS_PAGER="" MSYS_NO_PATHCONV=1
APP=elnino-tracker STACK=heatwave-setup REPO=Ainaganiu/elnino_tracker

step() { printf '\n== %s\n' "$1"; }
stack() {
  aws cloudformation deploy --stack-name "$STACK" --template-file infra/setup.yaml --capabilities CAPABILITY_IAM \
    --no-fail-on-empty-changeset --tags project="$APP" --parameter-overrides AppName="$APP" "$@"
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
connect() { # type, name, environments, then options used only when it is first created
  local type=$1 name=$2 envs=() e; for e in $3; do envs+=(--env "$e"); done; shift 3
  if aws amplifygen3 integration get --name "$name" >/dev/null 2>&1; then aws amplifygen3 integration connect --name "$name" --app "$APP" "${envs[@]}"
  else aws amplifygen3 integration connect "$type" --name "$name" --app "$APP" "${envs[@]}" "$@"; fi
}
names() { aws amplifygen3 var list --app "$APP" --env "$1"; } # only those set by hand, and secrets without their values
has() { grep -qE "(^|[^A-Z_])$2([^A-Z_]|\$)" <<<"$1"; }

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

  # Read once, outside any "if", so that a failed call stops the script instead of looking like a missing setting.
  live_names=$(names production); preview_names=$(names preview)

  step "Integrations: Bedrock for the assistant, SNS for WhatsApp"
  for old in BEDROCK_REGION BEDROCK_MODEL_ID WHATSAPP_TOPIC_ARN; do # set by hand in an earlier guide; they would clash
    if has "$live_names" "$old"; then aws amplifygen3 var unset "$old" --app "$APP" --env production; fi
  done
  connect bedrock heatwave_ai "production preview" --arn "arn:aws:bedrock:$AWS_REGION::foundation-model/amazon.nova-lite-v1:0"
  connect custom heatwave_whatsapp production --arn "$topic" --integ-env-var "WHATSAPP_TOPIC_ARN=$topic"

  step "GitHub: main deploys to production, pull requests labelled preview get one"
  github_environment production main
  github_environment preview

  step "App secret" # made here, sent straight to where it is needed, never shown or saved
  if ! has "$preview_names" APP_SECRET; then
    openssl rand -hex 32 | tr -d '\r\n' | aws amplifygen3 var set APP_SECRET --secret --app "$APP" --env preview
  fi
  # The live app and GitHub must hold the same secret, so if either lacks it both get a new one. GitHub's old one goes
  # first: if a step fails, it stays missing, and the next run sets both again.
  github_secrets=$(gh secret list --repo "$REPO" --env production --json name --jq '.[].name')
  if has "$live_names" APP_SECRET && has "$github_secrets" APP_SECRET; then echo "Already set"
  else
    if has "$github_secrets" APP_SECRET; then gh secret delete APP_SECRET --repo "$REPO" --env production; fi
    secret=$(openssl rand -hex 32)
    printf %s "$secret" | aws amplifygen3 var set APP_SECRET --secret --app "$APP" --env production
    printf %s "$secret" | gh secret set APP_SECRET --repo "$REPO" --env production
    unset secret
  fi
  gh label create preview --repo "$REPO" --description "Deploy a preview of this pull request" --force >/dev/null
  gh variable set DEPLOY_ROLE_ARN --repo "$REPO" --body "$(output DeployRoleArn)"
  gh variable set PREVIEW_DEPLOY_ROLE_ARN --repo "$REPO" --body "$(output PreviewDeployRoleArn)"
  step "Deploys go through GitHub Actions only, after the tests pass"
  details=$(aws amplifygen3 app get --app "$APP" --output json) # outside the "if", so that a failed call stops the script
  if ! grep -q '"RepositoryUrl": "http' <<<"$details"; then echo "Not connected to a repository, so there is nothing to turn off"
  else
    for e in production preview; do aws amplifygen3 env edit --app "$APP" --env "$e" --deploy-on-push disable --deploy-on-pull-request disable; done
  fi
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
whatsapp)
  accounts=$(aws socialmessaging list-linked-whatsapp-business-accounts --query "linkedAccounts[?registrationStatus=='COMPLETE'].id" --output text | tr -d '\r')
  [[ "$accounts" == waba-* && "$accounts" != *[[:space:]]* ]] || { echo "This needs exactly one linked WhatsApp account in $AWS_REGION. Found: ${accounts:-none}"; exit 1; }
  topic=$(output WhatsAppTopicArn 2>/dev/null) || topic=""
  [[ "$topic" == arn:* ]] || { echo "Run prepare first: bash scripts/setup-aws.sh prepare you@example.com"; exit 1; }

  step "Messages people send go to the app"
  aws socialmessaging put-whatsapp-business-account-event-destinations --id "$accounts" --event-destinations "eventDestinationArn=$topic"

  step "Alert message, for Meta to approve"
  if aws socialmessaging list-whatsapp-message-templates --id "$accounts" --query 'templates[].templateName' --output text | tr '\t\r' '\n\n' | grep -qx heat_alert; then echo "Already sent"
  else
    aws socialmessaging create-whatsapp-message-template --id "$accounts" --cli-binary-format raw-in-base64-out --template-definition '{"name":"heat_alert","language":"en","category":"UTILITY","components":[{"type":"BODY","text":"Heat alert for {{1}}: tomorrow it will feel like {{2}}. {{3}} Reply STOP to end these alerts.","example":{"body_text":[["Kano","41\u00b0C","Extreme heat warning: rest in shade at midday and drink water often."]]}}]}'
  fi

  step "Phone number" # read from AWS and stored in Amplify, not shown here
  read -r phone_id number < <(aws socialmessaging get-linked-whatsapp-business-account --id "$accounts" --query 'account.phoneNumbers[0].[phoneNumberId,phoneNumber]' --output text | tr -d '\r')
  number=${number//[^0-9]/}
  [[ "$phone_id" == phone-number-id-* && ${#number} -ge 7 ]] || { echo "The account has no phone number yet"; exit 1; }
  aws amplifygen3 var set WHATSAPP_NUMBER "$number" --app "$APP" --env production >/dev/null
  aws amplifygen3 var set WHATSAPP_PHONE_NUMBER_ID "$phone_id" --app "$APP" --env production >/dev/null
  step "Connected. It starts with the next deploy, and evening alerts once Meta approves the message" ;;
email)
  [[ "${2:-}" == *@*.* ]] || { echo "Add the address that alerts are sent from"; exit 1; }
  if aws sesv2 get-email-identity --email-identity "$2" >/dev/null 2>&1; then echo "Already added"
  else aws sesv2 create-email-identity --email-identity "$2" --tags Key=project,Value="$APP" >/dev/null; fi
  aws amplifygen3 var set EMAIL_FROM "$2" --app "$APP" --env production
  step "Open the email from Amazon and confirm the address. Then run: bash scripts/setup-aws.sh deploy" ;;
rollback)
  aws amplifygen3 rollback --app "$APP" --env production
  step "The previous version is back. Fix main before the next push, or the push will replace it" ;;
usage)
  aws amplifygen3 app get --app "$APP" ;;
end-previews)
  # Without the label, the next push to an open pull request would make the database again.
  for pr in $(gh pr list --repo "$REPO" --label preview --json number --jq '.[].number' | tr -d '\r'); do gh pr edit "$pr" --repo "$REPO" --remove-label preview; done
  for name in $(aws amplifygen3 branch list --app "$APP" --env preview --query 'branches[].BranchName' --output text | tr -d '\r'); do
    aws amplifygen3 branch delete --app "$APP" --env preview --name "$name" --allow-deployed-branch --yes
  done
  step "Preview databases are gone. Labelling a pull request "preview" makes a new one" ;;
*) sed -n '2,11p' "$0"; exit 1 ;;
esac
