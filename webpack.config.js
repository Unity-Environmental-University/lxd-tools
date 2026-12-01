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
  outputPath === path.resolve(__dirname, "lxd-extension-build");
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

const postcssLoader = {
  loader: "postcss-loader",
  options: {
    postcssOptions: {
      plugins: function () {
        return [require("autoprefixer")];
      },
    },
  },
};
const cssRule = {
  test: /\.css$/, // Match regular CSS files
  // CSS modules are intentionally unsupported: no rule handles *.module.css, so importing one fails the build
  // instead of being silently bundled as global CSS.
  exclude: /\.module\.css$/,
  use: ["style-loader", "css-loader", postcssLoader],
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
      loader: "postcss-loader",
      options: {
        postcssOptions: {
          plugins: function () {
            return [require("autoprefixer")];
          },
        },
      },
    },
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
  new webpack.NormalModuleReplacementPlugin(/node:/, (resource) => {
    const mod = resource.request.replace(/^node:/, "");
    switch (mod) {
      case "assert":
        resource.request = "assert";
        break;
    }
  }),
  ...getHtmlPlugins(["popup", "search"]),
];

module.exports = {
  mode: isDevelopment ? "development" : "production",
  performance: {
    hints: isDevelopment ? false : "warning",
  },
  optimization: {
    minimize: !isDevelopment,
  },
  cache: {
    type: "filesystem",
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
