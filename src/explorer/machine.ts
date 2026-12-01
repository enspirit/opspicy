// This machine, as a request or an option names it. Pure.
//
// The API of a served explorer runs cases and signs actors in, so it is offered on this machine
// and answers its own page: who asks is told by the host a request names and by the origin it
// comes from, which a browser says for a page and a page cannot change. What is not plainly this
// machine is not: a name that only resolves to it, a short form of its address.

/** The name in a host, without its port: `[::1]:8080` names `::1`, `LocalHost.:8080` names `localhost`. */
function named(host: string): string {
  const bracketed = /^\[([0-9a-f.]*:[0-9a-f:.]*)\](?::\d+)?$/i.exec(host);
  if (bracketed) return (bracketed[1] ?? '').toLowerCase();
  // More than one colon is an address of IPv6 said bare, as `--host=::1` says it: it has no port.
  const bare = (host.match(/:/g) ?? []).length > 1 ? host : host.replace(/:\d+$/, '');
  return bare.toLowerCase().replace(/\.$/, '');
}

/** An address of IPv4 that never leaves the machine: 127.0.0.0/8, each part written plainly. */
const LOOPBACK = /^127(?:\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

/** A host that is this machine: `localhost`, `::1`, an address under 127, whatever its port, its case, or the dot that ends its name. */
export function isLoopback(host: string): boolean {
  const name = named(host);
  return name === 'localhost' || name === '::1' || LOOPBACK.test(name);
}

/**
 * An address said as such, IPv4 or IPv6, and no name: what a container's port is reached by. A
 * name is not one, since a name of another site can be made to lead to any address (DNS rebinding).
 */
function isAddress(name: string): boolean {
  return name.includes(':') || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(name);
}

/**
 * Whether a request is the page's own: it names this machine, and comes from nowhere else. A
 * browser says the origin of whatever is more than a reading, so a request that says none is no
 * page of another site. With `anyHost` (the operator's word that the server is reached through a
 * published port, as in a container), a host is also any address, but still not a name: the origin
 * must be the very host the request names, and a page of another site cannot make that so.
 */
export function ownPage(host: string | undefined, origin: string | undefined, anyHost = false): boolean {
  if (host === undefined || !(isLoopback(host) || (anyHost && isAddress(named(host))))) return false;
  return origin === undefined || origin.toLowerCase() === `http://${host.toLowerCase()}`;
}

/** Where a server is, as a reader types it: an address of IPv6 between brackets. */
export const urlOf = (host: string, port: number): string => `http://${host.includes(':') ? `[${host}]` : host}:${port}/`;
