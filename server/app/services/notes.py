import re

_FENCED_CODE = re.compile(r"```[\s\S]*?```", re.MULTILINE)
_LINK = re.compile(r"\[([^\]]*)\]\([^)]*\)")
_HEADING = re.compile(r"^#{1,6}\s*", re.MULTILINE)
_EMPHASIS = re.compile(r"[*_`]+")
_LIST_MARKER = re.compile(r"^[\s]*[-*+]\s+", re.MULTILINE)


def make_excerpt(markdown: str) -> str:
    text = _FENCED_CODE.sub("", markdown)
    text = _LINK.sub(r"\1", text)
    text = _HEADING.sub("", text)
    text = _LIST_MARKER.sub("", text)
    text = _EMPHASIS.sub("", text)

    result: list[str] = []
    non_ws = 0
    for ch in text:
        if ch.isspace():
            if result and not result[-1].isspace():
                result.append(" ")
            continue
        result.append(ch)
        non_ws += 1
        if non_ws >= 120:
            break
    return "".join(result).strip()[:200]
