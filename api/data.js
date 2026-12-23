// Reads the qoh tab of the mock-data sheet. The sheet must be viewable by anyone with the link.
const URL_CSV = 'https://docs.google.com/spreadsheets/d/1mMM3GQq5NyZ3ov9hQsC60h8oHxORJuYe_Z5XTaCjRY8/export?format=csv&gid=1159776946';

module.exports = async (req, res) => {
  try {
    const r = await fetch(URL_CSV);
    const type = r.headers.get('content-type') || '';
    if (!r.ok || !type.includes('text/csv')) throw new Error('Sheet is not viewable by link');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
    res.status(200).send(await r.text());
  } catch (e) {
    console.error(e);
    res.status(502).send('Could not read the Google Sheet. Check that anyone with the link can view it.');
  }
};
