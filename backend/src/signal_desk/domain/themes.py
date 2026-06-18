DEFAULT_NEWS_THEMES = [
    "World",
    "Politics",
    "Government",
    "Elections",
    "Policy",
    "Law",
    "Justice",
    "Defense",
    "National security",
    "Diplomacy",
    "Conflict",
    "Human rights",
    "Migration",
    "Business",
    "Economy",
    "Markets",
    "Finance",
    "Banking",
    "Real estate",
    "Labor",
    "Supply chains",
    "Energy",
    "Technology",
    "AI",
    "Startups",
    "Security",
    "Cybersecurity",
    "Privacy",
    "Software",
    "Hardware",
    "Semiconductors",
    "Telecom",
    "Social media",
    "Gaming",
    "Science",
    "Space",
    "Physics",
    "Biology",
    "Environment",
    "Climate",
    "Weather",
    "Health",
    "Medicine",
    "Public health",
    "Mental health",
    "Food",
    "Agriculture",
    "Transportation",
    "Infrastructure",
    "Education",
    "Research",
    "Culture",
    "Arts",
    "Entertainment",
    "Media",
    "Sports",
    "Local news",
    "Crime",
    "Courts",
    "Disasters",
    "Travel",
    "Lifestyle",
    "Religion",
    "Opinion",
]


def allowed_news_themes(user_themes: list[str]) -> list[str]:
    seen: set[str] = set()
    themes: list[str] = []

    for theme in [*DEFAULT_NEWS_THEMES, *user_themes]:
        normalized = " ".join(theme.split()).strip()
        key = normalized.casefold()

        if not normalized or key in seen:
            continue

        seen.add(key)
        themes.append(normalized)

    return themes