import type { CommentMarkdownLinkClickHandler } from '@/components/comment-markdown/comment-markdown-element-renderers'
import { routeNativeChatHref } from '../../../../../../shared/native-chat/file-access/native-chat-href-routing'

/** A link handler for a transcript with no workspace of its own: a file link goes to `openFile`, any other does nothing. */
export function nativeChatOpenFileLinkClick(
  openFile: (filePath: string) => void
): CommentMarkdownLinkClickHandler {
  return (event, href) => {
    const route = routeNativeChatHref(href)
    if (route.kind === 'file') {
      event.preventDefault()
      event.stopPropagation()
      openFile(route.pathText)
    }
  }
}
