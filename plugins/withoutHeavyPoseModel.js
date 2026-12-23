const { withAppBuildGradle } = require('expo/config-plugins');

const PATTERN = /ignoreAssetsPattern '([^']*)'/;

/** The pose library ships three models. MOTION never uses the heavy one, which adds 30 MB on Android. */
module.exports = (config) => withAppBuildGradle(config, (gradle) => {
  if (!PATTERN.test(gradle.modResults.contents)) throw new Error('withoutHeavyPoseModel: ignoreAssetsPattern was not found in app/build.gradle');
  gradle.modResults.contents = gradle.modResults.contents.replace(PATTERN, (line, list) => (list.includes('pose_landmarker_heavy') ? line : `ignoreAssetsPattern '${list}:!pose_landmarker_heavy.task'`));
  return gradle;
});
