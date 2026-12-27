# Setting up AWS

Region: London (`eu-west-2`). You run these steps once. After that, every push to `main` is tested and deployed by GitHub Actions.

## 1. Create the roles, WhatsApp topic and budget alarm

`infra/setup.yaml` creates a role that lets the app do only what it needs, a role that only this repository can deploy with, and an email warning when costs pass half of $10 a month.

```bash
aws cloudformation deploy --region eu-west-2 --stack-name heatwave-setup --template-file infra/setup.yaml \
  --capabilities CAPABILITY_IAM --parameter-overrides BudgetEmail=YOUR_EMAIL
aws cloudformation describe-stacks --region eu-west-2 --stack-name heatwave-setup --query "Stacks[0].Outputs"
```

If it says the GitHub provider already exists, add `ExistingGitHubProviderArn=<its ARN>`.

## 2. Create the app and give it its role

```bash
aws amplifygen3 create --region eu-west-2 --name heatwave-tracker --role-permissions-mode full
aws amplifygen3 env edit --region eu-west-2 --env production --role-arn <AppRoleArn>
```

`full` means the app can use everything its role allows, which WhatsApp needs. `AppRoleArn` allows very little. Run the second command before the first deployment: until then the app has the broad role that Amplify creates.

## 3. Set the app's settings

```bash
openssl rand -hex 32 > .secrets/app-secret   # .secrets/ is never committed
tr -d '\n' < .secrets/app-secret | aws amplifygen3 var set APP_SECRET --secret --region eu-west-2 -e production
tr -d '\n' < .secrets/app-secret | gh secret set APP_SECRET --env production
aws amplifygen3 var set BEDROCK_REGION eu-west-2 --region eu-west-2 -e production
aws amplifygen3 var set BEDROCK_MODEL_ID amazon.nova-lite-v1:0 --region eu-west-2 -e production
```

Create the GitHub environment `production` first (repository Settings, Environments) and limit it to the `main` branch.

## 4. Turn on deployment

```bash
gh variable set DEPLOY_ROLE_ARN --body <DeployRoleArn>
```

Push to `main`. When the deployment finishes, open its address, then:

```bash
gh variable set APP_URL --body https://YOUR_LIVE_ADDRESS
```

## 5. Connect WhatsApp

1. In the AWS console (London), open AWS End User Messaging, then Social messaging, and add a WhatsApp business account. The phone number must be able to receive a text or call, and must not be in use in the WhatsApp app.
2. Set its event destination to the topic in `WhatsAppTopicArn`.
3. Create a **utility** template named `heat_alert`, language English (`en`), and wait for Meta to approve it:

   > Heat alert for {{1}}: tomorrow it will feel like {{2}}. {{3}} Reply STOP to end these alerts.

   Samples: `Kano`, `41°C`, `Stay out of the midday sun and drink water often.`
4. Set the numbers, then deploy again:

   ```bash
   aws amplifygen3 var set WHATSAPP_NUMBER <number in full, digits only> --region eu-west-2 -e production
   aws amplifygen3 var set WHATSAPP_PHONE_NUMBER_ID <phone-number-id-...> --region eu-west-2 -e production
   aws amplifygen3 var set WHATSAPP_TOPIC_ARN <WhatsAppTopicArn> --region eu-west-2 -e production
   ```
5. After that deployment, run step 1 again with `AppUrl=https://YOUR_LIVE_ADDRESS` added. This connects incoming messages to the app.

## Switching things off

- AI answers: `aws amplifygen3 var set ASSISTANT_AI off --region eu-west-2 -e production`, then deploy. People still get answers from the forecast.
- Alerts: disable the "Evening heat alerts" workflow in GitHub. It also keeps the free database awake, so visit the Reports page at least weekly if you do.
