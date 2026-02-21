/** @type {import('jest').Config} */
const config = {
  preset: "jest-expo",
  roots: ["<rootDir>"],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/$1",
  },
  setupFiles: ["<rootDir>/jest.setup.ts"],
};

module.exports = config;
