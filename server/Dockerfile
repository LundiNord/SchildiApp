# PocketBase from the official release, checked against the published checksum.
FROM alpine:3.21

ARG PB_VERSION=0.43.1
ARG TARGETARCH=amd64

RUN apk add --no-cache ca-certificates unzip wget \
 && wget -q "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_${TARGETARCH}.zip" -O /tmp/pb.zip \
 && wget -q "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/checksums.txt" -O /tmp/checksums.txt \
 && cd /tmp && grep "pocketbase_${PB_VERSION}_linux_${TARGETARCH}.zip" checksums.txt | sed 's#  .*#  pb.zip#' | sha256sum -c - \
 && unzip /tmp/pb.zip pocketbase -d /pb \
 && rm /tmp/pb.zip /tmp/checksums.txt \
 && adduser -D -H pocketbase \
 && mkdir -p /pb/pb_data && chown pocketbase /pb/pb_data

COPY pb_migrations /pb/pb_migrations
COPY pb_hooks /pb/pb_hooks

USER pocketbase
WORKDIR /pb
EXPOSE 8090

CMD ["/pb/pocketbase", "serve", "--http=0.0.0.0:8090", "--dir=/pb/pb_data", "--migrationsDir=/pb/pb_migrations", "--hooksDir=/pb/pb_hooks"]
