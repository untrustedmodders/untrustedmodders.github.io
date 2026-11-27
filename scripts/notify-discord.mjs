// Announces a build release in Discord. Runs after the site is deployed, so
// the links in the message already show the new release.
//
//   BUILD=plugify-source2 VERSION=1.2.0 DISCORD_WEBHOOK=... node scripts/notify-discord.mjs
//
// Without DISCORD_WEBHOOK the message is printed instead of sent. With MESSAGE_ID
// the announcement already posted by the webhook is edited instead of a new one.
const INDEX_URL = process.env.BUILDS_INDEX_URL ?? 'https://untrustedmodders.github.io/plugify-builds/index.json';
const SITE_URL = 'https://plugify.net';
const COLOR = 0x00dc82;
const SPACER_URL = `${SITE_URL}/discord/embed-spacer.png`;
// The mascots from the plugify-mascot repository, rendered into public/discord/mascots
const MASCOTS = ['pluggy', 'sockie', 'volt', 'dock'];
const GAMES = { cs2: 'Counter-Strike 2' };
// Custom emoji of the Discord server shown before the title, an empty value removes it
const EMOJI = process.env.DISCORD_EMOJI ?? '<:build:1575801801486377000>';
// Discord allows 4096 characters in an embed description
const DESCRIPTION_LIMIT = 3000;

const { BUILD, VERSION, DISCORD_WEBHOOK, MESSAGE_ID } = process.env;
if (!BUILD || !VERSION) {
  console.error('BUILD and VERSION are required.');
  process.exit(1);
}
if (MESSAGE_ID && !/^\d+$/.test(MESSAGE_ID)) {
  console.error(`MESSAGE_ID must be a Discord message id, got ${JSON.stringify(MESSAGE_ID)}.`);
  process.exit(1);
}

// The release notes are written by release-please: drop the version heading,
// the commit links and the "bump ..." entries (the component list below says
// the same with versions), turn section headings into bold lines.
function formatChangelog(changelog) {
  const sections = changelog
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&')
    .replace(/^##? .*$/m, '')
    .replace(/ \(\[[0-9a-f]{7,}\]\([^)]*\)\)/g, '')
    .split(/^### /m)
    .slice(1)
    .map(section => {
      const [heading, ...lines] = section.split('\n');
      const items = lines
        .filter(line => line.startsWith('* ') && !/\bbump\b/i.test(line))
        .map(line => `- ${line.slice(2)}`);
      return items.length ? `**${heading.trim()}**\n${items.join('\n')}` : '';
    });
  return sections.filter(Boolean).join('\n\n');
}

// Components whose version differs from the previous stable release
function formatComponents(release, previous) {
  if (!previous) return '';
  const before = new Map(previous.components.map(c => [c.name, c.version]));
  const lines = [];
  if (previous.core !== release.core) lines.push(`- Plugify core ${previous.core} → ${release.core}`);
  for (const c of release.components) {
    const old = before.get(c.name);
    before.delete(c.name);
    if (old === c.version) continue;
    const name = c.release_url ? `[${c.name}](${c.release_url})` : c.name;
    lines.push(old ? `- ${name} ${old} → ${c.version}` : `- ${name} ${c.version} (new)`);
  }
  for (const name of before.keys()) lines.push(`- ${name} (removed)`);
  return lines.length ? `**What's changed**\n${lines.join('\n')}` : '';
}

function limit(text) {
  if (text.length <= DESCRIPTION_LIMIT) return text;
  const cut = text.slice(0, DESCRIPTION_LIMIT);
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

const stable = build.releases.filter(r => r.channel === 'stable');
const previous = stable[stable.indexOf(release) + 1];
// The mascots take turns release by release, so neighbours never repeat and
// editing an announcement later keeps its mascot
const mascot = MASCOTS[(stable.length - 1 - stable.indexOf(release)) % MASCOTS.length];

const games = (build.games ?? []).map(game => `**${GAMES[game] ?? game}**`).join(', ');
const intro = `A new stable build${games ? ` for ${games}` : ''} is ready to download.`;
const description = [intro, formatComponents(release, previous), formatChangelog(release.changelog ?? '')]
  .filter(Boolean)
  .join('\n\n');

const page = `${SITE_URL}/builds/${BUILD.replace(/^plugify-/, '')}`;
const payload = {
  embeds: [
    {
      author: { name: 'New build released' },
      title: `${EMOJI} ${build.title} · v${release.version}`.trim(),
      url: page,
      description: limit(description),
      color: COLOR,
      thumbnail: { url: `${SITE_URL}/discord/mascots/${mascot}.png` },
      fields: [
        { name: 'Version', value: release.version, inline: true },
        { name: 'Plugify core', value: release.core, inline: true },
        ...(previous ? [{ name: 'Previous build', value: previous.version, inline: true }] : []),
      ],
      footer: { text: 'plugify.net' },
      // A transparent 500x2 strip, the same one the other embeds of the server use, so they all have one width
      image: { url: SPACER_URL },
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
if (MESSAGE_ID) webhook.pathname += `/messages/${MESSAGE_ID}`;
webhook.searchParams.set('with_components', 'true');

const sent = await fetch(webhook, {
  method: MESSAGE_ID ? 'PATCH' : 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(payload),
});
if (!sent.ok) {
  console.error(`Discord refused the message: HTTP ${sent.status} ${await sent.text()}`);
  process.exit(1);
}
console.log(`✓ ${MESSAGE_ID ? 'Updated the announcement of' : 'Announced'} ${build.title} v${release.version}.`);
