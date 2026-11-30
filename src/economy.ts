import { supabase, OWNER_USERNAME } from './supabase';
import { syncProfileAppearance } from './avatar';

export const LEGIRANK_COST = 300;
export const LEGIRANK_ICONS = ['None', '👑', '🐉', '🔥', '💎', '🚀', '⚡', '🦊', '👾', '🌟'];

export function isLegiUser(profile: {
  username?: string;
  has_legirank?: boolean;
} | null): boolean {
  if (!profile) return false;
  if ((profile.username || '').toLowerCase() === OWNER_USERNAME) return true;
  return Boolean(profile.has_legirank);
}

export async function awardMessageCoins(userId: string, isReply: boolean) {
  const { data } = await supabase
    .from('profiles')
    .select('cg_coins, reply_count')
    .eq('id', userId)
    .single();

  if (!data) return;

  let nextCoins = (data.cg_coins || 0) + 2;
  let nextReplies = data.reply_count || 0;

  if (isReply) {
    nextReplies += 1;
    if (nextReplies % 60 === 0) {
      nextCoins += 10;
    }
  }

  await supabase
    .from('profiles')
    .update({ cg_coins: nextCoins, reply_count: nextReplies })
    .eq('id', userId);
}

export async function buyLegiRank(userId: string): Promise<{ ok: boolean; msg: string }> {
  const { data } = await supabase
    .from('profiles')
    .select('cg_coins, has_legirank')
    .eq('id', userId)
    .single();

  if (!data) return { ok: false, msg: 'Profile not found.' };
  if (data.has_legirank) return { ok: true, msg: 'You already own LegiRank!' };
  if ((data.cg_coins || 0) < LEGIRANK_COST) {
    return {
      ok: false,
      msg: `Need ${LEGIRANK_COST} CG! (You have ${data.cg_coins || 0} CG)`,
    };
  }

  const { error } = await supabase
    .from('profiles')
    .update({
      cg_coins: (data.cg_coins || 0) - LEGIRANK_COST,
      has_legirank: true,
    })
    .eq('id', userId);

  if (error) return { ok: false, msg: error.message };
  return { ok: true, msg: '🎉 Unlocked LegiRank!' };
}

export async function cycleLegiAvatarIcon(
  userId: string,
  username: string,
  currentIcon?: string | null
): Promise<string | null> {
  const idx = LEGIRANK_ICONS.indexOf(currentIcon || 'None');
  const nextLabel = LEGIRANK_ICONS[(idx + 1) % LEGIRANK_ICONS.length];
  const nextVal = nextLabel === 'None' ? null : nextLabel;

  syncProfileAppearance(username, undefined, undefined, nextVal);
  await supabase.from('profiles').update({ avatar_icon: nextVal }).eq('id', userId);
  return nextVal;
}
