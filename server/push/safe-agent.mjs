// UnifiedPush endpoints can point to any server (the person's own ntfy, for example). So that
// nobody can make the push container call addresses inside the server's network, every request
// to such an endpoint resolves the name itself and refuses private, loopback and other
// non-public addresses. The check happens in the connection's own DNS lookup, so a name can't
// switch to an internal address between the check and the request.
import { lookup as dnsLookup } from 'node:dns';
import https from 'node:https';
import { BlockList, isIP } from 'node:net';

const blocked = new BlockList();
for (const [net, bits] of [
  ['0.0.0.0', 8], // "this network"
  ['10.0.0.0', 8], // private
  ['100.64.0.0', 10], // carrier-grade NAT
  ['127.0.0.0', 8], // loopback
  ['169.254.0.0', 16], // link-local, cloud metadata services
  ['172.16.0.0', 12], // private (also Docker's networks)
  ['192.0.0.0', 24], // protocol assignments
  ['192.0.2.0', 24], // documentation
  ['192.168.0.0', 16], // private
  ['198.18.0.0', 15], // benchmarking
  ['198.51.100.0', 24], // documentation
  ['203.0.113.0', 24], // documentation
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // reserved, broadcast
]) {
  blocked.addSubnet(net, bits, 'ipv4');
}
for (const [net, bits] of [
  ['::', 128], // unspecified
  ['::1', 128], // loopback
  ['64:ff9b::', 96], // NAT64, could reach private IPv4 addresses
  ['64:ff9b:1::', 48], // local NAT64
  ['100::', 64], // discard
  ['2001:db8::', 32], // documentation
  ['fc00::', 7], // unique local
  ['fe80::', 10], // link-local
  ['ff00::', 8], // multicast
]) {
  blocked.addSubnet(net, bits, 'ipv6');
}

/** Whether an IP address is on the public internet */
export function isPublicAddress(address) {
  const family = isIP(address);
  if (family === 4) return !blocked.check(address, 'ipv4');
  if (family !== 6) return false;
  // IPv4 written as IPv6 (::ffff:10.0.0.1) counts as the IPv4 address
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (mapped) return isPublicAddress(mapped[1]);
  return !blocked.check(address, 'ipv6');
}

/** dns.lookup that fails unless every address of the name is public */
export function publicLookup(hostname, options, callback) {
  if (typeof options === 'function') [options, callback] = [{}, options];
  const opts = typeof options === 'number' ? { family: options } : { ...options };
  dnsLookup(hostname, { ...opts, all: true }, (err, addresses) => {
    if (err) return callback(err);
    if (!addresses.length || !addresses.every((a) => isPublicAddress(a.address))) {
      const error = new Error(`push: ${hostname} is not a public address`);
      error.code = 'ENOTPUBLIC';
      return callback(error);
    }
    if (opts.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
}

/** https.Agent for requests to UnifiedPush endpoints */
export const publicAgent = () => new https.Agent({ lookup: publicLookup, keepAlive: true, maxSockets: 20 });
