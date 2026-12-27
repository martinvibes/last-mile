import type { Service } from '../kit/types.ts';
import { cryptoPrice } from './crypto-price.ts';
import { currency } from './currency.ts';

export const services: Service[] = [cryptoPrice, currency];
