import fs from 'node:fs';
const env = Object.fromEntries(
  fs
    .readFileSync('.env', 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.includes('=') && !l.startsWith('#'))
    .map((l) => {
      const i = l.indexOf('=');
      return [
        l.slice(0, i).trim(),
        l
          .slice(i + 1)
          .trim()
          .replace(/^["']|["']$/g, ''),
      ];
    }),
);
const g = JSON.parse(fs.readFileSync('config/guild.json', 'utf8'));
const H = { Authorization: `Bot ${env.DISCORD_TOKEN}` };
const api = async (p) => {
  const r = await fetch('https://discord.com/api/v10' + p, { headers: H });
  return [r.status, await r.json()];
};
const UAC = 1n << 31n;
const [s1, roles] = await api(`/guilds/${g.guildId}/roles`);
console.log('roles status', s1);
const want = {
  everyone: g.guildId,
  guest: g.roles.guest,
  sdkMember: g.roles.sdkMember,
  junior: g.roles.sdkJuniorMember,
};
for (const [k, id] of Object.entries(want)) {
  const r = roles.find((x) => x.id === id);
  console.log(
    k,
    r ? r.name + ' useAppCommands=' + ((BigInt(r.permissions) & UAC) !== 0n) : 'NOT FOUND',
  );
}
const [s2, perms] = await api(
  `/applications/${env.DISCORD_CLIENT_ID}/guilds/${g.guildId}/commands/permissions`,
);
console.log('cmd perms status', s2, JSON.stringify(perms).slice(0, 1500));
const [s3, cmds] = await api(`/applications/${env.DISCORD_CLIENT_ID}/guilds/${g.guildId}/commands`);
console.log(
  'commands',
  s3,
  Array.isArray(cmds)
    ? cmds.map((c) => `${c.type}:${c.name}:${c.default_member_permissions}`).join(' | ')
    : JSON.stringify(cmds),
);
const [, chans] = await api(`/guilds/${g.guildId}/channels`);
const bad = chans
  .filter((c) =>
    (c.permission_overwrites || []).some(
      (o) => [g.guildId, g.roles.guest].includes(o.id) && (BigInt(o.deny) & UAC) !== 0n,
    ),
  )
  .map((c) => c.name);
console.log(
  'channels/categories denying UseAppCommands for everyone/guest:',
  bad.join(', ') || 'none',
);
