// Announces a build release in Discord. Runs after the site is deployed, so
// the links in the message already show the new release.
//
//   BUILD=plugify-source2 VERSION=1.2.0 DISCORD_WEBHOOK=... node scripts/notify-discord.mjs
//
// Without DISCORD_WEBHOOK the message is printed instead of sent.
const INDEX_URL = process.env.BUILDS_INDEX_URL ?? 'https://untrustedmodders.github.io/plugify-builds/index.json';
const SITE_URL = 'https://plugify.net';
const COLOR = 0x00dc82;
// Custom emoji of the Discord server shown before the title, an empty value removes it
const EMOJI = process.env.DISCORD_EMOJI ?? '<:build:1575801801486377000>';
// Discord allows 4096 characters in an embed description
const CHANGELOG_LIMIT = 1800;

const { BUILD, VERSION, DISCORD_WEBHOOK } = process.env;
if (!BUILD || !VERSION) {
  console.error('BUILD and VERSION are required.');
  process.exit(1);
}

// The release notes are written by release-please: drop the version heading
// and the commit links, turn section headings into bold lines.
function formatChangelog(changelog) {
  const text = changelog
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&')
    .replace(/^##? .*$/m, '')
    .replace(/ \(\[[0-9a-f]{7,}\]\([^)]*\)\)/g, '')
    .replace(/^### (.*)$/gm, '**$1**')
    .replace(/^\* /gm, '- ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (text.length <= CHANGELOG_LIMIT) return text;
  const cut = text.slice(0, CHANGELOG_LIMIT);
  return `${cut.slice(0, cut.lastIndexOf('\n'))}\n…`;
}

const response = await fetch(INDEX_URL, { signal: AbortSignal.timeout(15_000) });
if (!response.ok) {
  console.error(`Builds index unavailable: HTTP ${response.status}`);
  process.exit(1);
}
const index = await response.json();

const build = index.builds?.[BUILD];
const release = build?.releases.find(r => r.version === VERSION && r.channel === 'stable');
if (!release) {
  console.error(`No stable release ${VERSION} of ${BUILD} in the builds index.`);
  process.exit(1);
}

const page = `${SITE_URL}/builds/${BUILD.replace(/^plugify-/, '')}`;
const payload = {
  embeds: [
    {
      title: `${EMOJI} ${build.title} · v${release.version}`.trim(),
      url: page,
      description: formatChangelog(release.changelog ?? ''),
      color: COLOR,
      fields: [{ name: 'Plugify core', value: release.core, inline: true }],
      timestamp: new Date(release.date).toISOString(),
    },
  ],
  // Link buttons under the embed: an action row (type 1) of buttons (type 2) with the link style (5)
  components: [
    {
      type: 1,
      components: [
        // The download page of the build: the OS and the host are picked there
        { type: 2, style: 5, label: 'Download', emoji: { name: 'download', id: '1575804735821193298' }, url: page },
        { type: 2, style: 5, label: 'Changelog', emoji: { name: 'changelog', id: '1575804763017187338' }, url: `${page}/changelog` },
      ],
    },
  ],
  allowed_mentions: { parse: [] },
};

if (!DISCORD_WEBHOOK) {
  console.log(JSON.stringify(payload, null, 2));
  process.exit(0);
}

// A webhook that is not owned by an application sends components only with this parameter
const webhook = new URL(DISCORD_WEBHOOK);
webhook.searchParams.set('with_components', 'true');

const sent = await fetch(webhook, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(payload),
});
if (!sent.ok) {
  console.error(`Discord refused the message: HTTP ${sent.status} ${await sent.text()}`);
  process.exit(1);
}
console.log(`✓ Announced ${build.title} v${release.version}.`);
