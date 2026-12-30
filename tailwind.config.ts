import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: { extend: { colors: { ink: "#30251f", paper: "#f8f5ef", sand: "#e8dfd2", champagne: "#b99b70" }, fontFamily: { editorial: ["Georgia", "serif"] } } },
  plugins: []
};
export default config;