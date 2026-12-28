# Plugins for Pi Roam

Three separate plugins for your agents in [Pi Roam](https://pi.dev/roam). One address installs all three. They do not need each other, so turn off the ones that you do not want.

## 1. Questions with options

The agent asks you with a card and waits for your answer. [Details](ask/README.md)

![A question card with three options](pictures/question.webp)

## 2. To-do list

The agent shows its steps and checks them off while it works. [Details](todo/README.md)

![A to-do list of six steps, two of them done](pictures/to-do-list.webp)

## 3. Web search and fetch

The agent searches the web and reads pages. You need [your own key](web/README.md#keys) for DeepSeek or Exa, and the searches and page addresses go to that company. [Details](web/README.md)

![An answer with sources from the web](pictures/web-search.webp)

## Install

On the Plugins page, choose **Add plugin** and enter:

```
https://github.com/svensvx/pi-roam-plugins
```

You need Pi Roam 1.10 or newer, Git and Node.js with npm. Each plugin has its own switch on the same page.

## License

[MIT](LICENSE). The question tool uses parameters and instructions from [rpiv-ask-user-question](https://github.com/juicesharp/rpiv-mono/tree/main/packages/rpiv-ask-user-question) by juicesharp (MIT), and its icons are [Lucide](https://lucide.dev) ([ISC and MIT](ask/icons.LICENSE.txt)). Earendil, DeepSeek and Exa have no part in this project.
