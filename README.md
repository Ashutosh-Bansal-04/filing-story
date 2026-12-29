# Company story from filings

**Live page:** https://filing-story.vercel.app

This page turns a company's official filings (a JSON file) into a story a business owner can read in one minute.
It is also useful for CAs and lawyers, because every figure can be traced back to its filing.

The page shows:

- a short summary and a warning about problems in the data
- a chart of revenue and profit
- what happened each year
- each data problem: what we found, what we did, and how sure we are
- a table with every value as filed and in lakhs

It opens with a made-up company, Tarangini Packaging. You can also upload or paste another file.
This is a take-home project for FileSure, not an official FileSure page.

## Run it

You need Node 22.12 or newer.

```
npm install
npm run dev      # open the Local link on your laptop
npm run phone    # open the Network link on a phone on the same Wi-Fi
npm test         # run all tests
npm run build    # make the live site in dist/
```

To try other data, click "Open another file" and choose a file from `test-files/`:

- `test-negative-revenue.json`: revenue is negative, so it is marked as unusual
- `test-misleading-summary.json`: one year does not fit, so the summary leaves it out

There is also a layout check at six screen sizes. It needs Python:

```
pip install playwright
playwright install chromium
npm run build:single
python3 scripts/check_layout.py
```

## How the parts connect

```
filings.json -> loadFilings -> checks -> buildStory -> page
```

| File | Job |
|---|---|
| `src/data/filings.json` | The original data. Never edited |
| `src/lib/loadFilings.js` | Reads the file and explains bad input |
| `src/lib/normalise.js` | Puts dates, years and units into one form |
| `src/lib/checks.js` | Finds problems and records what we did |
| `src/lib/unitCheck.js` | Finds years on the wrong scale, used by `checks.js` |
| `src/lib/buildStory.js` | Groups everything by financial year and writes the summary |
| `src/components/` | Draws the page |

## Main decisions and why

- **Never change data silently.** A corrected figure always keeps its original value, the reason and how sure we are.
- **Correct a unit only with strong evidence.** The years on both sides must agree, and one new unit must fix both revenue and profit. Otherwise we only mark the year. The exact limits are at the top of `unitCheck.js`.
- **Trust the largest group of years.** Years within 20 times of each other form a group. Years outside the largest group are marked as unusual. If there is a tie, we mark them all, because we cannot tell which is wrong.
- **Keep unusual years out of the summary trend.** They are mentioned separately, so the headline does not mislead.
- **Leave gaps for missing accounts.** We do not estimate.
- **Refuse the whole file if one filing cannot be read.** A partial story could mislead a CA. The page lists what to fix.
- **Use general rules.** The rules contain no company names or filing IDs, and a test checks this.
- **Keep files private.** They are read in the browser and never uploaded.

## Known limits

- A real fall or jump in revenue can look the same as a unit mistake.
- A wrong unit in the first or last year is marked, not corrected, because there is a year on only one side to compare with.
- Loans are matched by lender and exact amount, so a part repayment is marked as unmatched.
- Standalone and consolidated accounts are not told apart.
- Dates with slashes are read as day/month/year.

The AI chats used to build this are in `ai-chats/`.
