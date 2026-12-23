---
status: accepted
date: 2026-12-23
decision-makers: Michael Gkotsis (owner)
source: M0 plan 10.6 and 11.1; STD-SEC-04 (no DR or PA id)
---
# Lock the shell below the request filter: a resolver rule, a proxy that does not exist and a WebRTC policy

## Context and Problem Statement
ADR-0030 cancels every non-local request in the session and sets a strict content security policy. The offline test found two ways out below that filter: a page's `dns-prefetch` sent DNS queries, and WebRTC sent datagrams and tried a TCP tunnel (M00-T26). The application never used either. How are they closed?

## Decision Drivers
- No network request of any kind.
- The lock must hold even for code that the renderer should not contain.

## Considered Options
- Keep the filter and the policy only.
- Also close the way out in Chromium itself: switches and the WebRTC policy.

## Decision Outcome
Chosen option: "close it in Chromium itself". Main sets, before `ready`:
- `host-resolver-rules`: `MAP * ~NOTFOUND`, so every host name resolves to nothing;
- `proxy-server`: `http://127.0.0.1:9`, a proxy that does not exist, which also keeps the system's proxy settings and their discovery out;
- on every web contents, the WebRTC policy `disable_non_proxied_udp`.

The sources are `packages/app/src/main/security/switches.ts` and `lockdown.ts`. ADR-0030 stays valid; this adds to it.

### Consequences
- Good, because `app://` needs neither names nor a proxy, so nothing else changes.
- Bad, because nothing in the application can resolve a name or use WebRTC without a new decision.
- Chromium's resolver still connects one UDP socket to ask the system for an IPv6 route. It sends nothing, and the scan accepts only that.
- If something on the machine listened on port 9, a request that passed the filter would reach it. The scan reports every HTTP request sent, whatever its address.

### Confirmation
The control start of `pnpm tools offline` plants a `dns-prefetch`, STUN and TURN, and fails when one reaches a socket that sends. `lockdown.test.ts` holds the WebRTC policy.

## Pros and Cons of the Options
### Filter and policy only
- Bad, because neither sees these two.

## More Information
Task M00-T26 (commits 5577324, 94fa7a2 and 3fdc0b7). Spike S-18 is in ADR-0036.
