SITE_ARCHIVE := build/dist.tar.gz
SITE_URL := https://github.com/conao3/blog-stasis-src/releases/download/site/dist.tar.gz

all:

.PHONY: dev
dev:
	clojure -X blog-clojure.core/start-server

.PHONY: build
build:
	clojure -X blog-clojure.core/export

.PHONY: test
test: test-node test-clojure

.PHONY: test-node
test-node:
	node --test scripts/*.test.mjs

.PHONY: test-clojure
test-clojure:
	clojure -M:test

.PHONY: package
package:
	mkdir -p build
	tar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner --pax-option=delete=atime,delete=ctime \
	  -C target -cf $(SITE_ARCHIVE:.gz=) .
	gzip -n -9 -c $(SITE_ARCHIVE:.gz=) > $(SITE_ARCHIVE)
	rm -f $(SITE_ARCHIVE:.gz=)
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

SPECTRUM_REF := d3bd04c888933e6850e643ef17adb23aa2710611
SPECTRUM_FILES := color-palette semantic-color-palette color-aliases layout typography heading body code title detail

resources/spectrum/%.json: force-spectrum-fetch | resources/spectrum
	curl -fsSL -o $@.tmp https://raw.githubusercontent.com/adobe/spectrum-design-data/$(SPECTRUM_REF)/packages/tokens/src/$*.json
	mv $@.tmp $@

.PHONY: fetch-spectrum force-spectrum-fetch
fetch-spectrum: $(SPECTRUM_FILES:%=resources/spectrum/%.json)
force-spectrum-fetch:

.PHONY: spectrum
spectrum:
	node scripts/build-spectrum-tokens.mjs

.PHONY: oss-map
oss-map:
	node scripts/oss-map-layout.mjs

.PHONY: rhythm
rhythm:
	node scripts/rhythm.mjs $(ID)

.PHONY: voice-drift
voice-drift:
	node scripts/voice-drift.mjs $(ID)

.PHONY: voice-trend
voice-trend:
	node scripts/voice-drift.mjs --trend $(or $(N),5)

.PHONY: check-golden
check-golden:
	node scripts/voice-drift.mjs --check-golden

.PHONY: check-images
check-images:
	node scripts/check-images.mjs

.PHONY: check-symbols
check-symbols:
	node scripts/check-symbols.mjs

.PHONY: check-svg-fonts
check-svg-fonts:
	node scripts/check-svg-fonts.mjs $(ID)

.PHONY: check-audit
check-audit:
	node scripts/check-audit.mjs $(ID)

.PHONY: contributions
contributions:
	node scripts/update-contributions.mjs

.PHONY: post-index
post-index:
	node scripts/post-index.mjs build

.PHONY: check-post-index
check-post-index:
	node scripts/post-index.mjs check
