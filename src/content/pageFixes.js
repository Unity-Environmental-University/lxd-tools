import {anchor} from "@/canvasAnchors";

(async() => {
  let link = document.querySelector(anchor("pagesNavLink"));
  if (link) {
    let url = link.getAttribute('href');
    url = url.replace('wiki', 'pages');
    link.setAttribute("href", url);
  }

})();