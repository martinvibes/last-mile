import { BlockList, isIP } from 'node:net';
import { BadInput } from './types.ts';

const ports = new Set([443, 465, 636, 853, 993, 995, 8443]);

const blocked = new BlockList();
for (const range of ['0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16', '172.16.0.0/12', '192.0.0.0/24', '192.0.2.0/24', '192.88.99.0/24', '192.168.0.0/16', '198.18.0.0/15', '198.51.100.0/24', '203.0.113.0/24', '224.0.0.0/4', '240.0.0.0/4']) {
  const [net, bits] = range.split('/');
  blocked.addSubnet(net, Number(bits), 'ipv4');
}
for (const range of ['2001::/23', '2001:db8::/32', '2002::/16', '3fff::/20']) {
  const [net, bits] = range.split('/');
  blocked.addSubnet(net, Number(bits), 'ipv6');
}
const global6 = new BlockList();
global6.addSubnet('2000::', 3, 'ipv6');

/** True only for addresses on the open internet. Anything private, local, reserved or unreadable is false. */
export function isPublicAddress(ip: string): boolean {
  if (isIP(ip) === 4) return !blocked.check(ip, 'ipv4');
  if (isIP(ip) !== 6 || ip.includes('%')) return false;
  const short = new URL(`http://[${ip}]`).hostname.slice(1, -1);
  const inside = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(short); // an IPv4 address written as IPv6
  if (inside) {
    const [hi, lo] = [parseInt(inside[1], 16), parseInt(inside[2], 16)];
    return isPublicAddress([hi >> 8, hi & 255, lo >> 8, lo & 255].join('.'));
  }
  return global6.check(short, 'ipv6') && !blocked.check(short, 'ipv6');
}

/** Reads a host from a name, an address or a web address. Unusual spellings such as 0x7f.1 come out as plain addresses. */
export function parseHost(s: string): { host: string; port: number } {
  const text = s.trim();
  const bad = () => new BadInput(`"${text}" is not a public host name. Send something like example.com.`);
  if (isIP(text) === 6) return { host: text, port: 443 };
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    throw bad();
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw bad();
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (isIP(host) !== 6 && !host.includes('.')) throw bad();
  const port = Number(url.port || 443);
  if (!ports.has(port)) throw new BadInput(`Port ${port} is not supported. Use one of ${[...ports].join(', ')}.`);
  return { host, port };
}
