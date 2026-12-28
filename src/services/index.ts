import { audit } from './audit.ts';
import type { Service } from '../kit/types.ts';
import { cryptoPrice } from './crypto-price.ts';
import { currency } from './currency.ts';
import { cve } from './cve.ts';
import { dns } from './dns.ts';
import { forecast } from './forecast.ts';
import { sanctions } from './sanctions.ts';
import { ssl } from './ssl.ts';
import { temperature } from './temperature.ts';
import { supply } from './supply.ts';
import { transaction } from './transaction.ts';
import { unemployment } from './unemployment.ts';
import { vendor } from './vendor.ts';
import { wallet } from './wallet.ts';

export const services: Service[] = [cryptoPrice, currency, temperature, cve, ssl, dns, unemployment, wallet, transaction, supply, sanctions, vendor, forecast, audit];
