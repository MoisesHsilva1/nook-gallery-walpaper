const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

function buildNode(node, attributes, children) {
  for (const [name, value] of Object.entries(attributes)) {
    if (value === undefined || value === null || value === false) {
      continue;
    }

    if (name === 'text') {
      node.textContent = String(value);
    } else if (name === 'class') {
      node.className = value;
    } else if (name === 'dataset') {
      Object.assign(node.dataset, value);
    } else {
      node.setAttribute(name, value === true ? '' : String(value));
    }
  }

  for (const child of [].concat(children)) {
    if (child === undefined || child === null || child === false) {
      continue;
    }

    node.append(child);
  }

  return node;
}

export function createElement(tag, attributes = {}, children = []) {
  return buildNode(document.createElement(tag), attributes, children);
}

export function createElementSVG(tag, attributes = {}, children = []) {
  return buildNode(document.createElementNS(SVG_NAMESPACE, tag), attributes, children);
}
