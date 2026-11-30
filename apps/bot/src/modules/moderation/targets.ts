/**
 * Shared checks for commands that act on a member.
 */
import type { ChatInputCommandInteraction, GuildMember } from 'discord.js';
import { ValidationError } from '../../core/errors/AppError.js';
import { hierarchyProblem } from './hierarchy.js';

/** Throws ValidationError if the moderator may not act on `target`. */
export function assertCanModerate(
  interaction: ChatInputCommandInteraction<'cached'>,
  target: GuildMember,
): void {
  assertMemberCanModerate(interaction.member, target);
}

/** Same check, for any interaction (buttons, forms, Apps commands). */
export function assertMemberCanModerate(actor: GuildMember, target: GuildMember): void {
  const me = actor.guild.members.me;
  const problem = hierarchyProblem(
    {
      id: actor.id,
      isOwner: actor.guild.ownerId === actor.id,
      highestRolePosition: actor.roles.highest.position,
    },
    {
      id: target.id,
      isOwner: actor.guild.ownerId === target.id,
      isBot: target.user.bot,
      highestRolePosition: target.roles.highest.position,
    },
    me?.roles.highest.position ?? 0,
  );
  if (problem !== null) throw new ValidationError(problem);
}

/** Get the required "user" option as a member of the server. */
export function requireMember(
  interaction: ChatInputCommandInteraction<'cached'>,
  option = 'user',
): GuildMember {
  const member = interaction.options.getMember(option);
  if (member === null) throw new ValidationError('That person is not in the server.');
  return member;
}

/** Text for Discord's own audit log (max 512 characters). */
export function auditReason(moderatorTag: string, reason: string): string {
  return `${reason} | by ${moderatorTag}`.slice(0, 512);
}
