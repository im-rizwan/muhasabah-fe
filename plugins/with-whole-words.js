// Keeps the last word of short texts on Android 15 and later.
//
// React Native measures a text by its letters' advance. From Android 15 on, the
// system's text view breaks lines by the letters' drawn edges, for apps that
// target it. A last letter that reaches past its advance, as "y" does in our
// font, is then too wide for a button measured to fit: "All day" broke after
// "All", and the second line was cut off. This tells the text view to break
// lines the way they were measured, as every Android before did.
//
// Take this out once React Native measures by the drawn edges too.
const { withAndroidStyles, AndroidConfig } = require('expo/config-plugins');

const TEXT = 'MuhasabahText';

function keepWords(styles) {
  const { assignStylesValue, getAppThemeGroup } = AndroidConfig.Styles;
  // The build puts the inner item in values-v35 by itself: older phones don't know it
  const own = assignStylesValue(styles, { add: true, parent: { name: TEXT, parent: 'android:Widget.Material.TextView' }, name: 'android:useBoundsForWidth', value: 'false' });
  return assignStylesValue(own, { add: true, parent: getAppThemeGroup(), name: 'android:textViewStyle', value: `@style/${TEXT}` });
}

module.exports = function withWholeWords(config) {
  return withAndroidStyles(config, (mod) => {
    mod.modResults = keepWords(mod.modResults);
    return mod;
  });
};

module.exports.keepWords = keepWords;
