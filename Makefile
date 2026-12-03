SITE_ARCHIVE := build/dist.tar.gz
SITE_URL := https://github.com/conao3/blog-stasis-src/releases/download/site/dist.tar.gz

all:

.PHONY: dev
dev:
	clojure -X blog-clojure.core/start-server

.PHONY: build
build:
	clojure -X blog-clojure.core/export

.PHONY: package
package:
	mkdir -p build
	tar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner --pax-option=delete=atime,delete=ctime \
	  -C target -cf - . | gzip -n -9 > $(SITE_ARCHIVE)
	sha256sum $(SITE_ARCHIVE) | cut -d" " -f1 > SITE_SHA256

.PHONY: fetch-site
fetch-site:
	mkdir -p build
	curl -fsSL --retry 3 -o $(SITE_ARCHIVE) $(SITE_URL)
	echo "$$(cat SITE_SHA256)  $(SITE_ARCHIVE)" | sha256sum --check
	rm -rf target
	mkdir target
	tar -xzf $(SITE_ARCHIVE) -C target

resources/spectrum:
	mkdir -p $@

resources/spectrum/%.json: resources/spectrum
	curl -L https://raw.githubusercontent.com/adobe/spectrum-tokens/refs/heads/main/packages/tokens/src/$*.json > $@

SPECTRUM_FILE += color-aliases.json
SPECTRUM_FILE += color-component.json
SPECTRUM_FILE += color-palette.json
SPECTRUM_FILE += icons.json
SPECTRUM_FILE += layout-component.json
SPECTRUM_FILE += layout.json
SPECTRUM_FILE += semantic-color-palette.json
SPECTRUM_FILE += typography.json

.PHONY: fetch
fetch: $(SPECTRUM_FILE:%=resources/specturm/%)

.PHONY: oss-map
oss-map:
	node scripts/oss-map-layout.mjs

.PHONY: rhythm
rhythm:
	node scripts/rhythm.mjs $(ID)

.PHONY: check-images
check-images:
	node scripts/check-images.mjs

.PHONY: contributions
contributions:
	node scripts/update-contributions.mjs
