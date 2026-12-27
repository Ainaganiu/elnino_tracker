# Heatwave tracker

A web app for people in Nigeria to see how hot it will feel today, when it is safe to be outside, and how today compares with the 30-year normal during El Niño.

Built with Next.js on AWS Amplify, for the AWS "Amplify Your Ideas" hackathon (`#social-good`).

## What it does

- **Today:** how hot it feels hour by hour, the coolest time for a market trip, farm work or exercise, how hot the night will be, and advice for outdoor workers, older adults, pregnant people, athletes and children. Save the towns of family and friends, hear the advice read aloud, or share it.
- **Map:** how far each state is from its normal high, the week ahead and local areas in each state, and a street map of over 19,000 places that help in the heat: water, shade, food, shelter, clinics and markets.
- **Reports:** neighbours post power cuts, water shortages and extreme heat. Reports disappear after 24 hours.
- **Alerts:** a WhatsApp message or email the evening before a dangerous day. No account needed.
- **Assistant:** answers heat questions from the live forecast. Danger signs always get a fixed answer that points to 112.
- **First aid:** signs of heat stroke and heat exhaustion, and what to do. It opens without internet, like the last forecast.

## How it uses AWS Amplify

| Amplify feature | Used for |
| --- | --- |
| Hosting | The Next.js site and its API routes, deployed by GitHub Actions |
| Preview and rollback | Pull requests labelled `preview` are deployed for checking, with a database apart from the live one; one command restores the previous version |
| Database | PostgreSQL for reports, alert requests and usage limits, with row level security |
| Data API | Every read and write, from the server and from the moderation page |
| Auth | Moderator sign-in at `/team` to remove false or abusive reports. Visitors never sign in |
| Integrations | Amazon Bedrock for the assistant, and Amazon SNS for WhatsApp messages |

## Run it

Needs Node.js 24.

```bash
npm ci
npm run dev
```

Reports, alerts and AI answers need the AWS setup in [docs/setup.md](docs/setup.md). Everything else works without it.

Checks: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`.

## Privacy

Visitors have no accounts. Your place is kept in your browser. Reports store an area of about 100 metres. A phone number is stored only if you ask for WhatsApp alerts, and is deleted when you reply STOP.

## Data and credits

- Weather and place search: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0)
- 1991 to 2020 averages: [NASA POWER](https://power.larc.nasa.gov/), adjusted to match Open-Meteo using 2020 data
- El Niño index: [NOAA Climate Prediction Center](https://www.cpc.ncep.noaa.gov/)
- State boundaries: GRID3 through [geoBoundaries](https://www.geoboundaries.org/) (CC BY 4.0), simplified
- Places and local areas: [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL)
- Street map: [OpenFreeMap](https://openfreemap.org/) and OpenMapTiles

Health information in this app is general advice, not medical care.

## Licence

[Apache 2.0](LICENSE)
