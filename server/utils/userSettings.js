const UserSettings = require('../models/UserSettings');

const DEFAULTS = { reviewBelow: 70 };

async function getSettings(ownerUid) {
  const saved = await UserSettings.findOne({ ownerUid }).lean();
  return { reviewBelow: saved?.reviewBelow ?? DEFAULTS.reviewBelow };
}

/** How sure a suggestion has to be. A failure here never stops a meeting from being saved. */
const reviewBelow = (ownerUid) => getSettings(ownerUid).then((s) => s.reviewBelow, () => DEFAULTS.reviewBelow);

module.exports = { getSettings, reviewBelow, DEFAULTS };
