import type { Game } from '../data/games';

const wikiArticlePrefix = '<!-- game-night-wiki-v1 -->\n';

export function isFullWikiArticle(game: Game): boolean {
  return Boolean(game.articleMarkdown?.startsWith(wikiArticlePrefix));
}

export function getGameArticleMarkdown(game: Game): string {
  const savedContent = game.articleMarkdown || '';
  if (isFullWikiArticle(game)) {
    return savedContent.slice(wikiArticlePrefix.length);
  }

  const sections = [
    game.objective.trim() ? `## The quick version\n\n${game.objective.trim()}` : '',
    game.equipment.length ? `## On the table\n\n${game.equipment.map((item) => `- ${item}`).join('\n')}` : '',
    game.rules.length ? `## How to play\n\n${game.rules.map((rule, index) => `${index + 1}. ${rule}`).join('\n')}` : '',
    savedContent.trim(),
  ].filter(Boolean);

  return sections.join('\n\n');
}

export function saveGameArticleMarkdown(markdown: string): string {
  return `${wikiArticlePrefix}${markdown}`;
}
