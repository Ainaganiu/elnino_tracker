# Setting up AWS

Region: London (`eu-west-2`). You run these steps once. After that, every push to `main` is tested and deployed by GitHub Actions.

## 1. Set everything up

```bash
bash scripts/setup-aws.sh prepare YOUR_EMAIL
```

This creates, from `infra/setup.yaml`, the roles, the WhatsApp topic and an email warning when costs pass half of $10 a month. It then sets up the Amplify app `elnino-tracker` (creating it if needed), connects its integrations, sets the GitHub variables and turns off Amplify's own deploys, so that nothing goes live before the tests pass. The app and each deploy role can do only what the template lists. If it says the GitHub provider already exists, add `ExistingGitHubProviderArn=<its ARN>` to the `stack BudgetEmail` line in the script.

## 2. Put it online

```bash
bash scripts/setup-aws.sh deploy
```

Later, every push to `main` deploys by itself. The address is in the summary of the GitHub Actions run.

### Previews

Add the `preview` label to a pull request to deploy it for checking. Previews share one database, separate from the live one.

**The preview database never sleeps and uses the same free monthly allowance as the live site. If the allowance runs out, Amplify pauses both.** They do not come back by themselves: on the first of the next month, run `aws amplifygen3 backend resume --app elnino-tracker --region eu-west-2`. So end previews when you finish, and check the use now and then:

```bash
bash scripts/setup-aws.sh end-previews
bash scripts/setup-aws.sh usage
```

## 3. Turn on the evening alerts

```bash
bash scripts/setup-aws.sh live https://elnino-tracker.amplify.app
```

## 4. Make yourself a moderator

```bash
bash scripts/setup-aws.sh moderator YOUR_EMAIL
```

Open `/team` on the live site, type your email and choose "Set or reset password". There you can remove false or abusive reports. Nobody can sign up: every account is made with this command, and every account can remove reports.

## 5. Connect WhatsApp

1. In the AWS console (London), open AWS End User Messaging, then Social messaging, and add a WhatsApp business account. The phone number must be able to receive a text or call, and must not be in use in the WhatsApp app.
2. Set its event destination to the topic whose name starts with `heatwave-setup-WhatsAppTopic`.
3. Create a **utility** template named `heat_alert`, language English (`en`), and wait for Meta to approve it:

   > Heat alert for {{1}}: tomorrow it will feel like {{2}}. {{3}} Reply STOP to end these alerts.

   Samples: `Kano`, `41°C`, `Extreme heat warning: rest in shade at midday and drink water often.`
4. Set the numbers, then run the deploy command again:

   ```bash
   aws amplifygen3 var set WHATSAPP_NUMBER <number in full, digits only> --region eu-west-2 -e production
   aws amplifygen3 var set WHATSAPP_PHONE_NUMBER_ID <phone-number-id-...> --region eu-west-2 -e production
   ```

## 6. Connect email

1. Run this with the address that alerts are sent from, open the email Amazon sends to it, and confirm:

   ```bash
   bash scripts/setup-aws.sh email YOUR_SENDING_ADDRESS
   ```

2. In the AWS console (London), open Amazon SES, then Account dashboard, and choose **Request production access** (type: transactional). Say that people ask for the alerts, confirm by a link, and can stop with one click. Until AWS approves, emails reach only addresses verified in SES, up to 200 a day.
3. Run the deploy command again.

An address at your own domain is best. Emails sent through SES from a Gmail or Yahoo address often land in spam, because those providers do not vouch for them.

## If something breaks

```bash
bash scripts/setup-aws.sh rollback
```

The previous version of the site is back within moments. The database is not rolled back: schema changes have their reversal in `db/rollback/`.

## Switching things off

- AI answers: `aws amplifygen3 var set ASSISTANT_AI off --region eu-west-2 -e production`, then deploy. People still get answers from the forecast.
- Alerts: disable the "Evening heat alerts" workflow in GitHub. It also keeps the free database awake, so visit the Reports page at least weekly if you do.
