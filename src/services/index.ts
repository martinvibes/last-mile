import type { Service } from '../kit/types.ts';
import { cryptoPrice } from './crypto-price.ts';
import { currency } from './currency.ts';
import { cve } from './cve.ts';
import { dns } from './dns.ts';
import { ssl } from './ssl.ts';
import { temperature } from './temperature.ts';
import { unemployment } from './unemployment.ts';

export const services: Service[] = [cryptoPrice, currency, temperature, cve, ssl, dns, unemployment];
