/**
 * The messages the welcome module posts: welcome, rules panel, roles panel.
 */
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  type GuildMember,
  type MessageCreateOptions,
} from 'discord.js';
import { BOT_NAME, CLUB_NAME, COLOURS, HOME_CIRCUIT, SLOGAN } from '../../config/constants.js';
import { findChannel, type GuildConfig } from '../../config/guild.js';
import { brandingAttachments } from '../../core/embeds/embedFactory.js';
import { customId } from '../../core/types/Component.js';
import { channelUrl } from '../../core/utils/channels.js';
import { MAX_PART_LENGTH } from './nameRules.js';
import { SELF_ASSIGN_ROLES } from './roles.js';
import { RULES, RULES_INTRO, RULES_TITLE } from './rulesText.js';

export const IDS = {
  setNameButton: 'welcome.setName',
  nameForm: 'welcome.nameForm',
  agreeButton: 'welcome.agree',
  roleButton: 'welcome.role',
  firstNameInput: 'firstName',
  surnameInput: 'surname',
} as const;

const channel = (id: string): string => (id === '' ? '#(not set up)' : `<#${id}>`);

function setNameButton(): ButtonBuilder {
  return new ButtonBuilder()
    .setCustomId(IDS.setNameButton)
    .setLabel('Set your name')
    .setEmoji('✏️')
    .setStyle(ButtonStyle.Primary);
}

/** Welcome message posted in #welcome when someone joins. */
export function buildWelcomeMessage(
  member: GuildMember,
  config: GuildConfig,
): MessageCreateOptions {
  const sdkRules = findChannel(config, 'sdkRules');
  const chooseYourRoles = findChannel(config, 'chooseYourRoles');
  const branding = brandingAttachments();

  const embed = new EmbedBuilder()
    .setColor(COLOURS.brand)
    .setTitle(`Welcome to ${CLUB_NAME}`)
    .setThumbnail(branding.thumbnailUrl)
    .setImage(branding.bannerUrl)
    .setDescription(
      `Hi ${member.toString()}, great to have you here! SDK is a Deaf-led karting club based at ${HOME_CIRCUIT}.\n\n` +
        `**${SLOGAN}**\n\n` +
        `**Step 1** · Press **Set your name** below\n` +
        `**Step 2** · Read the rules in ${channel(sdkRules)} and press **I have read and agree**\n` +
        `**Step 3** · Pick your notifications in ${channel(chooseYourRoles)}`,
    )
    .setFooter({ text: `${BOT_NAME} • Member #${member.guild.memberCount}` })
    .setTimestamp();

  const buttons = new ActionRowBuilder<ButtonBuilder>().addComponents(setNameButton());
  if (sdkRules !== '') {
    buttons.addComponents(
      new ButtonBuilder()
        .setLabel('Rules')
        .setEmoji('📜')
        .setStyle(ButtonStyle.Link)
        .setURL(channelUrl(config.guildId, sdkRules)),
    );
  }
  if (chooseYourRoles !== '') {
    buttons.addComponents(
      new ButtonBuilder()
        .setLabel('Choose Roles')
        .setEmoji('🎯')
        .setStyle(ButtonStyle.Link)
        .setURL(channelUrl(config.guildId, chooseYourRoles)),
    );
  }

  return {
    content: `Welcome ${member.toString()}!`,
    embeds: [embed],
    components: [buttons],
    files: branding.files,
    // Ping only the new member, nobody else.
    allowedMentions: { users: [member.id] },
  };
}

/** Replace {channel:key} with a channel link, using any channel in guild.json. */
export function fillChannels(text: string, config: GuildConfig): string {
  const all = new Map<string, string>(
    Object.values(config.channels).flatMap((group) => Object.entries(group)),
  );
  return text.replace(/\{channel:(\w+)\}/g, (_match, key: string) => {
    const id = all.get(key);
    return id === undefined || id === '' ? 'the right channel' : `<#${id}>`;
  });
}

/**
 * The permanent rules message in #sdk-rules: logo banner, the rules,
 * and the Set your name / I have read and agree buttons.
 */
export function buildRulesMessage(config: GuildConfig, version: number): MessageCreateOptions {
  const branding = brandingAttachments();
  const banner = branding.files.find(
    (file) => file.name !== null && branding.bannerUrl.endsWith(file.name),
  );

  const bannerEmbed = new EmbedBuilder().setColor(COLOURS.brand).setImage(branding.bannerUrl);

  const rulesEmbed = new EmbedBuilder()
    .setColor(COLOURS.brand)
    .setTitle(RULES_TITLE)
    .setDescription(fillChannels(RULES_INTRO, config))
    .addFields(RULES.map((rule) => ({ name: rule.title, value: fillChannels(rule.text, config) })))
    .setFooter({ text: `${BOT_NAME} • Rules version ${version} • ${SLOGAN}` });

  const agreeEmbed = new EmbedBuilder()
    .setColor(COLOURS.success)
    .setTitle('✅ Agree to the SDK rules')
    .setDescription(
      '**Step 1** · Press **Set your name** (first name and surname)\n' +
        '**Step 2** · Press **I have read and agree**\n\n' +
        'You will then see SDK Information and the Public Community channels.',
    );

  const buttons = new ActionRowBuilder<ButtonBuilder>().addComponents(
    setNameButton(),
    new ButtonBuilder()
      .setCustomId(IDS.agreeButton)
      .setLabel('I have read and agree')
      .setEmoji('✅')
      .setStyle(ButtonStyle.Success),
  );
  return {
    embeds: [bannerEmbed, rulesEmbed, agreeEmbed],
    components: [buttons],
    files: banner ? [banner] : [],
  };
}

/** Permanent panel in #choose-your-roles. */
export function buildRolesPanel(config: GuildConfig): MessageCreateOptions {
  const embed = new EmbedBuilder()
    .setColor(COLOURS.brand)
    .setTitle('🎯 Choose your notifications')
    .setDescription(
      'Press a button to turn a notification **on**. Press it again to turn it **off**.\n\n' +
        SELF_ASSIGN_ROLES.map(
          (role) => `${role.emoji} **${role.label}** — ${fillChannels(role.description, config)}`,
        ).join('\n') +
        '\n\nThese roles only control notifications. They do not give membership.',
    )
    .setFooter({ text: `${BOT_NAME} • ${SLOGAN}` });

  const buttons = new ActionRowBuilder<ButtonBuilder>().addComponents(
    SELF_ASSIGN_ROLES.map((role) =>
      new ButtonBuilder()
        .setCustomId(customId(IDS.roleButton, role.key))
        .setLabel(role.label)
        .setEmoji(role.emoji)
        .setStyle(ButtonStyle.Secondary),
    ),
  );
  return { embeds: [embed], components: [buttons] };
}

/** The "Set your name" form. */
export function buildNameModal(): ModalBuilder {
  // Classic text boxes (action rows): every Discord app shows these, including older phone apps.
  // The newer "label" form layout failed to open on some phones.
  const input = (id: string, label: string, placeholder: string) =>
    new ActionRowBuilder<TextInputBuilder>().addComponents(
      new TextInputBuilder()
        .setCustomId(id)
        // eslint-disable-next-line @typescript-eslint/no-deprecated -- classic layout on purpose: works on older phone apps
        .setLabel(label)
        .setStyle(TextInputStyle.Short)
        .setMinLength(1)
        .setMaxLength(MAX_PART_LENGTH)
        .setPlaceholder(placeholder)
        .setRequired(true),
    );

  return (
    new ModalBuilder()
      .setCustomId(IDS.nameForm)
      .setTitle('Set your name')
      // eslint-disable-next-line @typescript-eslint/no-deprecated -- classic layout on purpose: works on older phone apps
      .addComponents(
        input(IDS.firstNameInput, 'First name', 'e.g. Jamie'),
        input(IDS.surnameInput, 'Surname (shown as your nickname)', 'e.g. Mackenzie'),
      )
  );
}
