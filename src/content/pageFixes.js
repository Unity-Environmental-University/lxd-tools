import {findAnchor} from "@/canvasAnchors";

(async() => {
  let link = findAnchor("pagesNavLink");
  if (link) {
    let url = link.getAttribute('href');
    url = url.replace('wiki', 'pages');
    link.setAttribute("href", url);
  }

})();