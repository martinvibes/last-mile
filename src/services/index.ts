import type { Service } from '../kit/types.ts';
import { boss } from './boss.ts';
import { checker } from './checker.ts';
import { facts } from './facts.ts';

export const services: Service[] = [...facts, boss, checker];
