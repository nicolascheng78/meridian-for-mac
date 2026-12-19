FROM meridian-qa:local AS build
RUN apt-get update && apt-get install -y --no-install-recommends build-essential libcap-ng-dev pkg-config
WORKDIR /qa/scratch/upstream
COPY scratch/upstream/openvpn-2.6.24.tar.gz scratch/upstream/openssl-3.5.10.tar.gz ./
RUN tar -xzf openvpn-2.6.24.tar.gz && tar -xzf openssl-3.5.10.tar.gz
COPY Meridian/tests/engine-linux.sh /qa/Meridian/tests/engine-linux.sh
RUN bash /qa/Meridian/tests/engine-linux.sh >/tmp/make.log 2>&1 || { tail -40 /tmp/make.log; exit 1; }
FROM meridian-qa:local
COPY --from=build /qa/scratch/bld/linux/ovpn/src/openvpn/openvpn /usr/local/bin/meridian-vpn
RUN /usr/local/bin/meridian-vpn --version
