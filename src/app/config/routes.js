import { homePage } from "../pages/home/index.js";
import { uploadPage } from "../pages/upload/index.js";
import { processingPage } from "../pages/processing/index.js";
import { resultPage } from "../pages/result/index.js";
import { demoPage } from "../pages/demo/index.js";
import { aboutPage } from "../pages/about/index.js";
import { designAResultPage } from "../pages/design-a/index.js";
import { designBResultPage } from "../pages/design-b/index.js";
import { designCResultPage } from "../pages/design-c/index.js";

export const routes = {
  "": homePage,
  "#/": homePage,
  "#/upload": uploadPage,
  "#/processing": processingPage,
  "#/result": resultPage,
  "#/demo": demoPage,
  "#/about": aboutPage,
  "#/design-a": designAResultPage,
  "#/design-b": designBResultPage,
  "#/design-c": designCResultPage,
};
