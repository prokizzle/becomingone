fastlane documentation
----

# Installation

Make sure you have the latest version of the Xcode command line tools installed:

```sh
xcode-select --install
```

For _fastlane_ installation instructions, see [Installing _fastlane_](https://docs.fastlane.tools/#installing-fastlane)

# Available Actions

## iOS

### ios test

```sh
[bundle exec] fastlane ios test
```

Run tests for an app. Usage: fastlane test app:GoodParts

### ios coverage_upload

```sh
[bundle exec] fastlane ios coverage_upload
```

Upload coverage to Coveralls. With no xcresult:, uploads every output/*.xcresult (includes fastlane test → output/TestResults.xcresult).

### ios test_coveralls

```sh
[bundle exec] fastlane ios test_coveralls
```

Run tests then upload coverage (needs COVERALLS_REPO_TOKEN + coveralls CLI). Usage: fastlane test_coveralls app:GoodParts

### ios beta

```sh
[bundle exec] fastlane ios beta
```

Build and upload to TestFlight. Usage: fastlane beta app:GoodParts

### ios release

```sh
[bundle exec] fastlane ios release
```

Build and upload to App Store. Usage: fastlane release app:GoodParts

### ios metadata

```sh
[bundle exec] fastlane ios metadata
```

Upload metadata to App Store Connect. Usage: fastlane metadata app:GoodParts

----

This README.md is auto-generated and will be re-generated every time [_fastlane_](https://fastlane.tools) is run.

More information about _fastlane_ can be found on [fastlane.tools](https://fastlane.tools).

The documentation of _fastlane_ can be found on [docs.fastlane.tools](https://docs.fastlane.tools).
