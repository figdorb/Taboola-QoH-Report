# Quality of Hire report

Demo dashboard for a Quality of Hire process. **All data is mock data.**

Data: [Google Sheet](https://docs.google.com/spreadsheets/d/1mMM3GQq5NyZ3ov9hQsC60h8oHxORJuYe_Z5XTaCjRY8/edit). The `qoh` tab calculates the scores, `api/data.js` reads it, and the page shows it. Changes to the sheet appear within a few minutes.

## Views
| View | Sees |
|---|---|
| HR | Overview, sources and recruiters, managers, and individual scores with CSV export |
| Head of department | Own department, group results only. Hiring managers compared on retention only |
| Hiring manager | Group results for own hires only |

Pick a view from the menu at the top right.

Group results need at least 5 hires, except that HR sees every source and recruiter by name. Final and provisional scores are never averaged together.

## Limits of the demo
- The view switch is not security. There is no sign-in, and `/api/data` returns every row. A real version would check who the user is and filter on the server.
- The small-group rules reduce, but do not fully prevent, working out a person's score by comparing views.

## At the company
Greenhouse and SuccessFactors data would load into BigQuery daily through Workato, BigQuery would calculate the scores, and the dashboard would read from BigQuery behind company sign-in.

## Deploy and test
Import the repo into Vercel with the framework preset "Other". No build step or keys. Run tests with `npm test`.
