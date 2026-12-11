import { prompts as battle } from './bank/battle.mjs';
import { prompts as worlds } from './bank/worlds.mjs';
import { prompts as culture } from './bank/culture.mjs';

export const prompts = [...battle, ...worlds, ...culture];
