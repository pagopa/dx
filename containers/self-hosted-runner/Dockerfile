
# === Stage 1: Install runner dependencies and mise ===
FROM ghcr.io/actions/actions-runner:2.339.1@sha256:c42d2486c3e48af611257202bf1616cceaa916d5b56d5a1c84a5a138d206e84f AS mise

ARG MISE_VERSION=2026.8.1
ARG MISE_SHA256=961b1fcc78830e861ab887abd19d9b961478bcf252e37881fdd61c81388308d4

ENV MISE_DATA_DIR=/home/runner/.local/share/mise
ENV PATH="${MISE_DATA_DIR}/shims:${MISE_DATA_DIR}/bin:${PATH}"

USER root

# The standalone pnpm binary installed by mise dynamically links libatomic,
# which is not present in the upstream actions runner image.
# - libatomic needed to satisfy the dynamic linking requirement of the pnpm binary.
RUN apt-get update && \
    apt-get install --no-install-recommends --yes libatomic1 && \
    rm -rf /var/lib/apt/lists/*

# Mise backends use standard XDG directories that vary by tool. Keep those
# roots writable without changing ownership outside those locations.
RUN install -d -o runner -g runner -m 0755 \
        /home/runner/.local/bin \
        /home/runner/.local/share \
        /home/runner/.local/state \
        /home/runner/.config \
        /home/runner/.cache \
        "${MISE_DATA_DIR}/bin" && \
    chown -R runner:runner \
        /home/runner/.local/bin \
        /home/runner/.local/share \
        /home/runner/.local/state \
        /home/runner/.config \
        /home/runner/.cache
RUN curl --fail --location --retry 5 --retry-all-errors --connect-timeout 30 \
        "https://github.com/jdx/mise/releases/download/v${MISE_VERSION}/mise-v${MISE_VERSION}-linux-x64" \
        --output "${MISE_DATA_DIR}/bin/mise" && \
    echo "${MISE_SHA256}  ${MISE_DATA_DIR}/bin/mise" | sha256sum --check --strict && \
    chmod +x "${MISE_DATA_DIR}/bin/mise"

# === Final Stage ===
FROM mise AS final

ENV MISE_ENV=runner

COPY entrypoint.sh /entrypoint.sh
COPY --chown=runner:runner mise.toml /home/runner/mise.toml
COPY --chown=runner:runner mise.runner.toml /home/runner/mise.runner.toml
RUN chmod +x /entrypoint.sh

USER runner

RUN set -eux; \
    cd /home/runner; \
    mise trust mise.toml; \
    MISE_ENV=runner mise trust mise.runner.toml; \
    MISE_ENV=runner mise install; \
    mise ls --current

RUN set -eux; \
    cd /home/runner; \
    openssl version; \
    mise --version; \
    mise ls --local --no-header;

RUN set -eux; \
    cd /home/runner; \
    test -s ./run.sh; \
    test -s ./externals/node24/bin/node; \
    ./externals/node24/bin/node --version

ENTRYPOINT ["/entrypoint.sh"]
