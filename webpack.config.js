/* eslint-disable @typescript-eslint/no-require-imports */
//via https://medium.com/@tharshita13/creating-a-chrome-extension-with-react-a-step-by-step-guide-47fe9bab24a1

const path = require("path");
const HTMLPlugin = require("html-webpack-plugin");
const CopyPlugin = require("copy-webpack-plugin");
const webpack = require("webpack");
const packageJson = require("./package.json");
const manifestSource = require("./manifest.source.json");
const { TsconfigPathsPlugin } = require("tsconfig-paths-webpack-plugin");
const isDevelopment = process.env.NODE_ENV !== "production";
const relativeOutputDir = process.env.BUILD_OUTPUT_DIR || "dist";
const outputPath = path.resolve(__dirname, relativeOutputDir);
const BASE_URL = "https://cdn-lxd-extension-delivery.unity.edu";
const isLocalBuild =
  outputPath === path.resolve(__dirname, "dist-dev");
// The unpacked build attached to GitHub Releases. It omits the manifest "key", so Chrome derives its own extension
// ID instead of the one the managed (group policy) install uses. Set only by the deploy workflow.
const isUnpackedReleaseBuild = process.env.UNPACKED_RELEASE_BUILD === "1";
const addonId = isLocalBuild
  ? "lxd-extension-local@unity.edu"
  : "lxd-extension@unity.edu";

// Single source of truth for the displayed extension name (manifest + page titles).
const extensionName = isLocalBuild
  ? `${manifestSource.name} (Local)`
  : manifestSource.name;

const entry = {
  popup: "./src/popup",
  search: "./src/search",
  "js/background": "./src/background",
  "js/content": "./src/content",
  "js/publish": "./src/publish",
  "js/reporting": "./src/reporting",

  "js/pageFixes": "./src/content/pageFixes.js",
  "js/speedGrader": "./src/ui/speedGrader",
  "js/ui/course": "./src/ui/course",
  "js/ui/account": "./src/ui/account",
  "js/ui/module": "./src/ui/module",
  "js/ui/syllabus": "./src/ui/syllabus",

  "js/rubricOrganize": "./src/ui/rubricOrganize/rubricOrganize.ts",
};

// Entries that the manifest injects as content scripts. Only these share vendor chunks: "js/content" is injected
// by the background script by file name, and popup/search are HTML pages, so none of them can pick up extra files.
const contentScriptEntries = new Set(
  manifestSource.content_scripts.flatMap((script) =>
    script.js.map((file) => file.replace(/\.js$/, "")),
  ),
);

// Libraries that several content scripts all bundle. Each becomes one file that those scripts load, instead of
// every script carrying its own copy. A package is only pulled out if at least two content scripts use it.
const sharedVendorGroup = (name, packages) => ({
  name: `js/shared/${name}`,
  test: new RegExp(`[\\\\/]node_modules[\\\\/](${packages.join("|")})[\\\\/]`),
  chunks: (chunk) => contentScriptEntries.has(chunk.name),
  minChunks: 2,
  enforce: true,
  priority: 10,
});

/**
 * Rewrites the content_scripts in the generated manifest so that each script is preceded by the shared chunks
 * webpack split out of it. manifest.source.json keeps listing only the entry files.
 */
class ContentScriptChunksPlugin {
  apply(compiler) {
    compiler.hooks.thisCompilation.tap("ContentScriptChunksPlugin", (compilation) => {
      compilation.hooks.processAssets.tap(
        {
          name: "ContentScriptChunksPlugin",
          stage: webpack.Compilation.PROCESS_ASSETS_STAGE_REPORT,
        },
        () => {
          const asset = compilation.getAsset("manifest.json");
          if (!asset) return;
          const manifest = JSON.parse(asset.source.source().toString());
          const sharedFiles = new Set();

          for (const script of manifest.content_scripts ?? []) {
            const files = [];
            for (const file of script.js) {
              const entrypoint = compilation.entrypoints.get(file.replace(/\.js$/, ""));
              const entryFiles = entrypoint
                ? entrypoint.chunks.flatMap((chunk) => [...chunk.files]).filter((f) => f.endsWith(".js"))
                : [file];
              for (const f of entryFiles) {
                if (f !== file) sharedFiles.add(f);
                if (!files.includes(f)) files.push(f);
              }
            }
            script.js = files;
          }

          for (const group of manifest.web_accessible_resources ?? []) {
            for (const f of sharedFiles) {
              if (!group.resources.includes(`${f}.map`)) group.resources.push(`${f}.map`);
            }
          }

          compilation.updateAsset(
            "manifest.json",
            new webpack.sources.RawSource(JSON.stringify(manifest, null, 2)),
          );
        },
      );
    });
  }
}

const cssRule = {
  test: /\.css$/, // Match regular CSS files
  // CSS modules are intentionally unsupported: no rule handles *.module.css, so importing one fails the build
  // instead of being silently bundled as global CSS.
  exclude: /\.module\.css$/,
  use: ["style-loader", "css-loader"],
};

const mjsRule = {
  test: /\.mjs$/,
  include: /node_modules/,
  type: "javascript/auto",
};

const tsRule = {
  test: /\.tsx?$/,
  use: [
    {
      loader: "ts-loader",
      options: {
        transpileOnly: isDevelopment,
        compilerOptions: { noEmit: false },
      },
    },
  ],
  exclude: /node_modules|__test__/,
};

const scssRule = {
  test: /\.(scss)$/,
  use: [
    "style-loader",
    "css-loader",
    {
      loader: "sass-loader",
      options: {
        api: "modern",
        sassOptions: {
          quietDeps: true,
          silenceDeprecations: ["import"],
          includePaths: [path.join(__dirname, "node_modules")],
        },
      },
    },
  ],
};

const _module = {
  rules: [mjsRule, tsRule, cssRule, scssRule],
};

function getHtmlPlugins(chunks) {
  return chunks.map(
    (chunk) =>
      new HTMLPlugin({
        title: extensionName,
        filename: `${chunk}.html`,
        chunks: [chunk],
      }),
  );
}

const transformManifest = (content) => {
  let manifest = JSON.parse(
    content.toString().replace(/\$BASE_URL\$/g, BASE_URL),
  );
  manifest.version = packageJson.version;

  if (isLocalBuild) {
    // Keep the unpacked development build separate from the published
    // extension in Chrome and Firefox without changing production identity.
    delete manifest.key;
    manifest.name = extensionName;
    manifest.version_name = `${packageJson.version}-local`;
    manifest.browser_specific_settings.gecko.id = addonId;
    delete manifest.browser_specific_settings.gecko.update_url;
  }

  if (isUnpackedReleaseBuild) {
    // Without "key", Chrome gives the unpacked folder its own ID, so it never collides with the
    // policy-installed extension. The Firefox id and update_url stay as they are.
    delete manifest.key;
  }

  return JSON.stringify(manifest, null, 2);
};

const transformUpdates = (content) => {
  let updates = JSON.parse(content.toString());

  if (!updates.addons) {
    updates.addons = {};
  }

  if (isLocalBuild) {
    delete updates.addons["lxd-extension@unity.edu"];
  }

  if (!updates.addons[addonId]) {
    updates.addons[addonId] = { updates: [] };
  }

  if (updates.addons[addonId].updates.length === 0) {
    updates.addons[addonId].updates.push({});
  }

  updates.addons[addonId].updates[0].version = packageJson.version;
  updates.addons[addonId].updates[0].update_link =
    `${BASE_URL}/lxd-extension-${packageJson.version}.xpi`;

  return JSON.stringify(updates, null, 2);
};

const transformUpdateXml = (content) => {
  return content
    .toString()
    .replace(/\$VERSION\$/g, packageJson.version)
    .replace(/\$BASE_URL\$/g, BASE_URL);
};

const createPlugins = () => [
  new webpack.ProvidePlugin({
    process: require.resolve("process/browser"),
  }),
  new CopyPlugin({
    patterns: [
      { from: "./README.md", to: "README.md" },
      {
        from: path.resolve(__dirname, "manifest.source.json"),
        to: "manifest.json",
        transform: transformManifest,
      },
      {
        from: path.resolve(__dirname, "updates.source.json"),
        to: "updates.json",
        transform: transformUpdates,
      },
      {
        from: path.resolve(__dirname, "update.source.xml"),
        to: "update.xml",
        transform: transformUpdateXml,
      },
      { from: "./img/*", to: "img/[name][ext]" },
    ],
  }),
  new ContentScriptChunksPlugin(),
  ...getHtmlPlugins(["popup", "search"]),
];

module.exports = {
  mode: isDevelopment ? "development" : "production",
  performance: {
    hints: isDevelopment ? false : "warning",
  },
  optimization: {
    minimize: !isDevelopment,
    splitChunks: {
      // Turn off webpack's default groups so nothing outside the groups below is split.
      cacheGroups: {
        defaultVendors: false,
        default: false,
        reactVendor: sharedVendorGroup("react", ["react", "react-dom", "scheduler"]),
        canvasVendor: sharedVendorGroup("ueu-canvas", ["@ueu[\\\\/]ueu-canvas"]),
        datepickerVendor: sharedVendorGroup("datepicker", ["react-datepicker", "date-fns", "@floating-ui[\\\\/][a-z-]+", "tabbable"]),
        polyfillVendor: sharedVendorGroup("polyfills", ["temporal-polyfill", "webextension-polyfill"]),
      },
    },
  },
  cache: {
    type: "filesystem",
    // Keep the unpacked release variant's cached manifest/page titles apart from the normal build's.
    name: isUnpackedReleaseBuild ? "unpacked-release" : "default",
    allowCollectingMemory: true,
  },
  entry,
  devtool: isDevelopment ? "cheap-module-source-map" : "source-map",
  module: _module,
  plugins: createPlugins(),
  resolve: {
    extensions: [".tsx", ".ts", ".js", ".mjs"],
    alias: {
      config: path.resolve(__dirname, process.env.NODE_ENV || "development"),
      "@ueu/ueu-canvas": path.resolve(
        __dirname,
        "node_modules/@ueu/ueu-canvas/dist",
      ),
    },
    plugins: [new TsconfigPathsPlugin({})],
  },
  stats: {
    errorDetails: true,
  },
  output: {
    path: outputPath,
    filename: "[name].js",
    chunkFilename: "[name].js",
    devtoolNamespace: extensionName,
  },
};
