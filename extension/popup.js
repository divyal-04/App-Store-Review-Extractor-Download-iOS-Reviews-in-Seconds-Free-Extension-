const btn = document.getElementById("downloadBtn");
const spinner = document.getElementById("spinner");
const status = document.getElementById("status");

btn.addEventListener("click", async () => {
    // UI Feedback: Start extraction
    btn.disabled = true;
    spinner.style.display = "inline-block"; // Matches the new CSS circle loader
    status.innerText = "Connecting to App Store...";

    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        const url = tab.url;

        // Validation
        if (!url || !url.includes("apps.apple.com")) {
            alert("Please navigate to an Apple App Store page first.");
            resetUI();
            return;
        }

        const country = url.split("apps.apple.com/")[1].split("/")[0];
        const idMatch = url.match(/id(\d+)/);

        if (!idMatch) {
            alert("Could not identify the App ID.");
            resetUI();
            return;
        }

        const appId = idMatch[1];
        const slug = url.split("/app/")[1].split("/id")[0] || "reviews";

        let reviews = [];
        let page = 1;

        // Extraction Loop
        while (page <= 10) { // RSS feed usually caps at 10 pages
            status.innerText = `Scraping page ${page}...`;

            const api = `https://itunes.apple.com/${country}/rss/customerreviews/page=${page}/id=${appId}/sortby=mostrecent/json`;

            const res = await fetch(api);
            if (!res.ok) break;

            const data = await res.json();
            const entries = data.feed.entry;

            // Break if no reviews or only the meta-entry exists
            if (!entries || entries.length <= 1) break;

            // entries[0] is usually app metadata, slice to get actual reviews
            entries.slice(1).forEach(e => {
                reviews.push({
                    Username: e.author.name.label,
                    Title: e.title.label,
                    Review: e.content.label.replace(/"/g, '""'), // Escape quotes for CSV
                    Rating: e["im:rating"].label,
                    Date: e.updated.label,
                    Version: e["im:version"].label
                });
            });

            page++;
        }

        if (reviews.length === 0) {
            status.innerText = "No reviews found.";
            resetUI();
            return;
        }

        status.innerText = `Finalizing ${reviews.length} reviews...`;

        // Generate CSV
        const headers = Object.keys(reviews[0]).join(",");
        const rows = reviews.map(r => 
            Object.values(r).map(v => `"${v}"`).join(",")
        );
        const csv = [headers, ...rows].join("\n");

        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const urlBlob = URL.createObjectURL(blob);

        // Trigger Download
        chrome.downloads.download({
            url: urlBlob,
            filename: `reviews_${slug}_${new Date().toISOString().split('T')[0]}.csv`
        });

        status.innerText = `Success! ${reviews.length} items saved.`;

    } catch (err) {
        status.innerText = "Error occurred.";
        console.error("Scraper Error:", err);
        alert("Extraction failed. Check console for details.");
    }

    resetUI();
});

function resetUI() {
    btn.disabled = false;
    spinner.style.display = "none";
}