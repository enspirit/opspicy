# opspicy: what reads and runs a suite of specifications. Node runs the
# TypeScript files directly: nothing is compiled.
#
# An image to build a suite's on: `FROM` it, copy the suite, and run
# `node /opt/opspicy/src/main.ts <the suite's directory>`.
#
# Not -alpine: emb runs a task in a container with bash.
FROM node:24-bookworm-slim

WORKDIR /opt/opspicy

# Manifests first, so a change to the runner does not reinstall.
COPY package*.json ./
RUN npm ci --omit=dev

COPY src ./src

USER node
