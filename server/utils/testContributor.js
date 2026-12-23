// GitHub's own test account was added to the live contributor wall while it
// was being tested. That one record is removed when the server starts, and
// the account can no longer be added.
const TEST_CONTRIBUTOR = 'octocat';

const isTestContributor = (username) => username.toLowerCase() === TEST_CONTRIBUTOR;
const removeTestContributor = (Collaborator) => Collaborator.deleteOne({ username: TEST_CONTRIBUTOR });

module.exports = { isTestContributor, removeTestContributor };
