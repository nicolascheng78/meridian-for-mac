FROM ubuntu:24.04
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends openvpn openssl ca-certificates iptables iproute2 procps iputils-ping curl python3-minimal && apt-get clean
