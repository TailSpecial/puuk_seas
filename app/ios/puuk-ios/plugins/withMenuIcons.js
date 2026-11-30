const { copyFile, mkdir, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { withXcodeProject } = require('expo/config-plugins');

const menuIcons = ['go-to-artist-singing', 'add-to-playlist'];

module.exports = (config) =>
  withXcodeProject(config, async (config) => {
    const { projectRoot, platformProjectRoot, projectName } = config.modRequest;
    const catalog = path.join(
      platformProjectRoot,
      projectName,
      'Images.xcassets',
    );

    for (const iconName of menuIcons) {
      const filename = `${iconName}.svg`;
      const imageSet = path.join(catalog, `${iconName}.imageset`);
      const contents = {
        images: [{ filename, idiom: 'universal' }],
        info: { author: 'xcode', version: 1 },
        properties: {
          'preserves-vector-representation': true,
          'template-rendering-intent': 'template',
        },
      };

      await mkdir(imageSet, { recursive: true });
      await copyFile(
        path.join(projectRoot, 'assets', filename),
        path.join(imageSet, filename),
      );
      await writeFile(
        path.join(imageSet, 'Contents.json'),
        `${JSON.stringify(contents, null, 2)}\n`,
      );
    }

    return config;
  });
