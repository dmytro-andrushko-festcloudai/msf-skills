// A reference is a site on the internet. An address that leads into the person's own network is refused.
import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';

const blocked = new BlockList();
for (const [network, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]]) blocked.addSubnet(network, bits, 'ipv4');
for (const [network, bits] of [['::', 127], ['64:ff9b::', 96], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]]) blocked.addSubnet(network, bits, 'ipv6');

/** An IPv4 address written as IPv6 is checked as IPv4 by BlockList itself. */
export const isPrivate = (ip) => blocked.check(ip, isIP(ip) === 6 ? 'ipv6' : 'ipv4');

export async function refusePrivate(address) {
  const url = new URL(address);
  const refuse = () => {
    throw new Error(`Only a public http(s) address can be copied, not ${address}`);
  };
  if (!['http:', 'https:'].includes(url.protocol)) refuse();
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const found = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (found.some((one) => isPrivate(one.address))) refuse();
}
