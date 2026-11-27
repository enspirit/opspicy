# opspicy, as a tool and as the base of a suite's image. Node runs the TypeScript files
# directly: nothing is compiled.
#
#   docker run --rm -v "$PWD":/suite:ro enspirit/opspicy:0.1.0 opspicy --check
#
# or `FROM` it, copy the suite, and run `opspicy` where the system is reached.
#
# Not -alpine: a suite's image is one a task is run in, with bash.
FROM node:24-bookworm-slim

LABEL org.opencontainers.image.source=https://github.com/enspirit/opspicy \
      org.opencontainers.image.licenses=MIT

WORKDIR /opt/opspicy

# Manifests first, so a change to the runner does not reinstall.
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY bin ./bin
COPY src ./src

# `opspicy`, and `tsc`, which a suite type-checks its config.ts with: the type it imports is
# /opt/opspicy/src/configuration.ts.
ENV PATH=/opt/opspicy/bin:/opt/opspicy/node_modules/.bin:$PATH

# Where a suite is mounted, or copied.
WORKDIR /suite
USER node
