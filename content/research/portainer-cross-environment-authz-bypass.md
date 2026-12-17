---
title: "Exploiting an Authorization Bypass in Portainer Stack Migration"
area: "Portainer · Container management"
status: "disclosed"
year: "2026"
date: 2026-12-17
tags: portainer, docker, kubernetes, podman, authorization, privilege-escalation, idor, container
summary: Portainer manages many Docker and Kubernetes environments from one place, and keeps users fenced into the environments they are granted. Stack migration broke that fence. The migrate handler checked the caller against the environment the stack was leaving, never the one it was going to, so a low-privilege user could deploy an attacker-controlled workload into an environment they were never allowed to touch. I reported it and the Portainer team fixed it in 2.45.5 and 3.2.0.
---

> **Advisory.** I reported this to the Portainer team and it is published as GHSA-26rq-47jh-jrgv (Moderate, CVSS 6.4). It affects Portainer from 2.21.4 up to and including 2.45.4, and the 3.x line from 3.0.0 up to and including 3.1, and is fixed in 2.45.5 (LTS) and 3.2.0 (Business Edition). Both Community Edition and Business Edition share the affected code. The disclosure process was smooth and the fix shipped quickly. Everyone running an affected version should update.
>
> **Scope.** Everything below was tested on my own lab. The proof of concept is deliberately harmless. The workload it deploys only prints its hostname and user and makes one outbound request to a callback address I control. There is no reverse shell and nothing destructive. The full proof-of-concept script lives in its own repository, linked at the end.

## TL;DR

Portainer lets you migrate a stack from one environment to another. The migrate handler authorizes the caller against the stack's current environment, the source, but never against the target environment named in the request. The target comes straight from the `EndpointID` field in the request body and is trusted as-is.

So any authenticated user with stack-management rights on a single environment can deploy a stack onto any environment in the instance, including ones they have no access to. Because the compose file is attacker-controlled, the workload that lands there can bind-mount the host filesystem, reach internal-only networks, and read secrets on an environment the user was never granted. The migrated stack is also removed from its source. In plain terms, a user boxed into a development environment can deploy into production.

![Overview of the attack. A low-privilege user authorized only on the test environment creates a stack there, then calls migrate with the target EndpointID set to production. The migrate handler authorizes the caller against the source (test) environment but never against the target (production) named in the request, so the attacker-controlled stack and its workload deploy into production, which the user was never granted.](assets/img/blog/portainer-attack-overview.svg)

The non-harmful proof-of-concept script, with setup and usage, is published in its own repository: [github.com/avdibasic/GHSA-26rq-47jh-jrgv](https://github.com/avdibasic/GHSA-26rq-47jh-jrgv).


## What Portainer is, and why this matters at scale

Portainer is a management platform for Docker, Swarm, and Kubernetes. It gives teams a single pane of glass over many container environments, and it leans heavily on per-environment access control to keep users confined to the environments they are supposed to see. That isolation boundary is one of the main reasons organisations put Portainer in front of their clusters in the first place.

It is also widely deployed. Portainer reports 4.5 billion cumulative image pulls and names organisations such as NASA, the US Navy, Volkswagen, and Vodafone among its users. When the control plane that enforces environment isolation stops enforcing it on one path, that reaches a lot of infrastructure.

## The mechanism

A Portainer stack belongs to an environment. The stack migration feature moves an existing stack to a different environment and redeploys it there. The request looks like this:

```
POST /api/stacks/{id}/migrate
Authorization: Bearer <caller jwt>
Content-Type: application/json

{ "EndpointID": <target environment id>, "Name": "...", "SwarmID": "", "IncludeRelatedVolumes": false }
```

Inside the handler, `stackMigrate` into `migrateStack`, the authorization checks run against the stack's existing environment. `AuthorizedEndpointOperation` and the stack-management permission check both read `stack.EndpointID`, the source, where the stack currently lives.

The target environment is a different value. It is `payload.EndpointID`, read from the request body. That value is written into the stack and passed on to the deploy step, and it is never checked against the caller's permissions for that destination. The code verifies you may act on the environment the stack is leaving, then deploys to the environment you asked for without asking whether you are allowed to be there.

A legacy `endpointId` query parameter on the same route was reviewed as part of the report. It is not a separate vector, because the body value overwrites it before use. The fix removed it anyway.

## The bug, step by step

1. A low-privilege user holds stack-management rights on one environment, the source. This is a normal, intended grant.

2. The user creates a stack on that source environment. Allowed.

3. The user calls `migrate` on that stack with `EndpointID` set to a target environment they have no rights on.

4. The handler authorizes the user against the source environment, which passes, and never authorizes against the target.

5. The stack's attacker-controlled compose file is deployed onto the target environment, and the stack record moves there.

The only precondition is stack-management rights on any one environment. Everything after that is a single authenticated request with no user interaction.

## Proof

My lab has an administrator, a low-privilege user `lowpriv`, and two environments: an `agent` environment that `lowpriv` is authorized for (the source), and the `local` environment, endpoint 3, that `lowpriv` is **not** authorized for (the target). The proof-of-concept runs entirely as `lowpriv`. The admin token is used only to gather independent evidence around the run, never to perform the exploit.

Before the run, endpoint 3 holds no stacks, and `lowpriv` cannot even see it in their endpoint list. The script authenticates both users, records the baseline, creates the stack on the source, and fires the migrate request at endpoint 3.

Steps to reproduce:

1. Run a vulnerable Portainer CE and an agent, both on 2.45.4. The agent is added as a second environment so there are two endpoints to cross between.

2. Create a standard user `lowpriv` and grant them stack-management rights on the agent environment only (the source). Leave the `local` environment (endpoint 3) with no grant for `lowpriv` (the target).

3. As `lowpriv`, create a stack on the agent environment. This is allowed.

4. As `lowpriv`, call `POST /api/stacks/{id}/migrate` with `EndpointID` set to the local environment, endpoint 3, which `lowpriv` has no access to.

5. The call returns `200`. The stack record and its container land on endpoint 3, and the benign workload beacons back, so the deployment on the unauthorized environment is confirmed.

The full script, its variables, and the lab setup are in the [proof-of-concept repository](https://github.com/avdibasic/GHSA-26rq-47jh-jrgv). The figures below walk through one run.

![The proof-of-concept running against the Portainer instance. On the left, the local environment (endpoint 3) before the attack with zero stacks. On the right, the script authenticates as admin and lowpriv, lists users and environments as evidence, shows that lowpriv cannot see endpoint 3, creates the stack on the authorized source, and begins the migration to the unauthorized target.](assets/img/blog/portainer-poc-run.png)

The migrated workload is a single `alpine` container that prints its hostname and user and makes one outbound request to a callback address. It is a harmless beacon, chosen to prove execution without shipping anything weaponized. When the stack lands on endpoint 3 and starts, the container reaches out and my listener catches it.

![The netcat listener on the attacker host catching the callback from the migrated container. The request carries the run marker, the container hostname, and the user the workload runs as, confirming the deployed workload executed on the unauthorized target environment.](assets/img/blog/portainer-callback.png)

After the migration, the same local environment that was empty now shows the stack and its running containers. The deploy did not just write a record, it executed a workload on an environment `lowpriv` was never granted.

![The local environment (endpoint 3) after the attack, now showing one stack and three running containers. The workload is live on the environment the low-privilege user had no access to.](assets/img/blog/portainer-dashboard-after.png)

The stack detail confirms the picture. The migrated stack is owned by `lowpriv`, running on the target environment, with the benign callback command visible on the container. A low-privilege user placed and ran a workload where they had no rights.

![The migrated stack detail on endpoint 3. The container is running, access control shows the authorized user is lowpriv, and the container command is the harmless hostname and callback beacon used for the proof.](assets/img/blog/portainer-migrated-stack.png)

## Impact

The published advisory rates this Moderate, CVSS 6.4. The score reflects where the damage lands. There is no direct impact on the Portainer server itself. The impact falls on the target environment, the one the attacker was never supposed to reach:

- **Cross-environment deployment.** A non-administrator deploys an arbitrary stack to any environment in the instance, defeating per-environment access control.
- **Host and data exposure on the target.** The compose file is attacker-controlled, so it can bind-mount the target host filesystem or reach internal-only services, exposing secrets and data on an environment the user was never granted.
- **Service tampering and lateral movement.** The attacker can modify or disrupt workloads on the target and pivot from a low-trust environment such as development into a high-trust one such as production.
- **Target reconnaissance.** The name-collision check queries the target before deployment, which reveals whether a given stack name already exists there.

The rating is bounded by the precondition that the attacker already holds stack-management rights on some environment. That is exactly why isolation between environments is supposed to hold. Portainer follows a shared-responsibility model: the operator decides who holds which grants, and Portainer is responsible for its own access controls doing what they claim. A request that should be refused but is accepted is a Portainer defect, and this was one.

## The fix

Stack migration now authorizes the target environment before anything is deployed or contacted on it. The caller must have access to the target and the right to manage stacks there, the same checks that apply when creating a stack. A caller who does not gets a permission-denied response. The behaviour is the same in Community Edition and Business Edition, including migration to a Kubernetes environment. The ineffective legacy `endpointId` query parameter was removed, so the target must be sent in the request body.

If you cannot upgrade immediately, the practical workaround is to remove stack create and manage rights from non-administrator users and teams on multi-environment instances, which removes the ability to invoke migration at all. It costs user self-service and it does not replace the fix, so upgrade to 2.45.5 or 3.2.0.

## Where defense has to start

This is a small bug with a clean lesson. When one action reads two environments, the source it is acting from and the target it is acting on, both have to be authorized, and the one that matters is the one the request gets to choose. Checking permissions on the resource that already exists feels natural, but the attacker does not control the source here. They control the target, supplied in the body, and that is the value the check has to cover. Authorize the thing the request chooses, not the thing it starts from.

