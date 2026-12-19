FROM meridian-qa:full
RUN apt-get update && apt-get install -y --no-remove --no-install-recommends qemu-system-x86 qemu-utils cloud-image-utils openssh-client netcat-openbsd && apt-get clean
WORKDIR /qa
