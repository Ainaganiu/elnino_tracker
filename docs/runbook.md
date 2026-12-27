# When something goes wrong

App: `elnino-tracker`, London (`eu-west-2`). Live address: https://elnino-tracker.amplify.app. Run commands from the repository.

| Problem | Do this |
| --- | --- |
| A new version is broken | `bash scripts/setup-aws.sh rollback`, then fix `main` before the next push |
| Reports or alerts fail everywhere | Check `bash scripts/setup-aws.sh usage`. If the backend is paused: `aws amplifygen3 backend resume --app elnino-tracker --region eu-west-2`. After the monthly allowance runs out, this works only from the first of the next month |
| A false or abusive report | Remove it at `/team` |
| Many abusive reports | `aws amplifygen3 var set REPORTS off --app elnino-tracker --env production --region eu-west-2`, then `bash scripts/setup-aws.sh deploy`. Set it to `on` to open them again |
| AI answers are wrong or cost too much | The same with `ASSISTANT_AI off`. People still get answers from the forecast |
| Alerts are wrong | Disable the "Evening heat alerts" workflow in GitHub |
| A secret was exposed | Set a new `APP_SECRET` in Amplify and GitHub, then deploy. Stop links in emails already sent will no longer work |

## Every week until February 12, 2027

- [ ] Open the live site on a phone: Today, Map, Reports, Alerts, First aid
- [ ] Ask the assistant one question
- [ ] Check that the last "Evening heat alerts" run passed. It also keeps the free database awake
- [ ] `bash scripts/setup-aws.sh usage`: the free plan allows 100 BCU-hours a month
- [ ] `bash scripts/setup-aws.sh end-previews` if any previews are left
