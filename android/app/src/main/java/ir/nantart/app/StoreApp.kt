package ir.nantart.app

import android.annotation.SuppressLint
import android.app.Activity
import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.os.Environment
import android.webkit.CookieManager
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView

object StoreDefaults {
    const val HOME_URL = "https://nantart.ir/"
    const val BASE_URL = "https://nantart.ir"
}

/** نوار ناوبری پایین: همان پنج مقصد نوار سریع خود سایت (حداکثر ۵ آیتم Material 3) */
private data class NavItem(val path: String, val label: Int, val icon: Int)

private val NAV_ITEMS = listOf(
    NavItem("/", R.string.nav_home, R.drawable.ic_nav_home),
    NavItem("/products", R.string.nav_products, R.drawable.ic_nav_bag),
    NavItem("/cart", R.string.nav_cart, R.drawable.ic_nav_cart),
    NavItem("/account", R.string.nav_account, R.drawable.ic_nav_account),
    NavItem("/info", R.string.nav_info, R.drawable.ic_nav_info)
)

/**
 * تزریق استایل پوستهٔ بومی: نوار پایین خود سایت پنهان می‌شود چون نوار بومی
 * Compose جای آن را می‌گیرد و فاصلهٔ پایین صفحه هم با آن هم‌تراز می‌شود.
 */
private val SHELL_SCRIPT = """
    (function () {
      try {
        if (document.getElementById('tart-android-shell')) return;
        var style = document.createElement('style');
        style.id = 'tart-android-shell';
        style.textContent = 'nav[aria-label="نوار سریع سفارش"]{display:none!important}' +
          '.store-scope{padding-bottom:0!important}' +
          'footer[data-print-hide]{padding-bottom:24px!important}';
        (document.head || document.documentElement).appendChild(style);
      } catch (e) {}
    })();
""".trimIndent()

private fun pathOf(url: String?): String {
    val path = url?.let { Uri.parse(it).path } ?: return "/"
    return path.ifBlank { "/" }
}

private fun selectedNavIndex(path: String): Int = when {
    path.startsWith("/product") -> 1
    path.startsWith("/cart") || path.startsWith("/checkout") -> 2
    path.startsWith("/account") || path.startsWith("/login") || path.startsWith("/orders") ||
        path.startsWith("/track") || path.startsWith("/b2b") -> 3
    path.startsWith("/info") || path.startsWith("/about") || path.startsWith("/blog") ||
        path.startsWith("/faq") || path.startsWith("/contact") || path.startsWith("/schedule") ||
        path.startsWith("/honors") || path.startsWith("/testimonials") ||
        path.startsWith("/shipping") || path.startsWith("/terms") || path.startsWith("/privacy") -> 4
    else -> 0
}

private fun isInternalHost(host: String): Boolean =
    host == "nantart.ir" || host.endsWith(".nantart.ir") ||
        host == "zarinpal.com" || host.endsWith(".zarinpal.com") ||
        host == "zarinpal.ir" || host.endsWith(".zarinpal.ir")

@Composable
fun StoreApp(startUrl: String) {
    val context = LocalContext.current
    val darkTheme = isSystemInDarkTheme()

    var progress by remember { mutableIntStateOf(0) }
    var showSplash by remember { mutableStateOf(true) }
    var offline by remember { mutableStateOf(false) }
    var currentPath by remember { mutableStateOf("/") }
    var canGoBack by remember { mutableStateOf(false) }
    val fileCallback = remember { mutableStateOf<ValueCallback<Array<Uri>>?>(null) }

    val fileChooser = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val callback = fileCallback.value
        fileCallback.value = null
        if (callback != null) {
            val uris: Array<Uri>? = if (result.resultCode == Activity.RESULT_OK) {
                val data = result.data
                val clip = data?.clipData
                when {
                    clip != null -> Array(clip.itemCount) { clip.getItemAt(it).uri }
                    data?.data != null -> arrayOf(data.data!!)
                    else -> null
                }
            } else {
                null
            }
            callback.onReceiveValue(uris)
        }
    }

    fun openExternal(uri: Uri) {
        try {
            context.startActivity(Intent(Intent.ACTION_VIEW, uri))
        } catch (_: Exception) {
            // برنامه‌ای برای باز کردن این نشانی روی دستگاه نیست
        }
    }

    fun injectShellStyle(view: WebView?) {
        view?.evaluateJavascript(SHELL_SCRIPT, null)
    }

    val webView = remember {
        WebView(context).apply {
            @SuppressLint("SetJavaScriptEnabled")
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                javaScriptCanOpenWindowsAutomatically = true
                mediaPlaybackRequiresUserGesture = true
                useWideViewPort = true
                loadWithOverviewMode = true
                builtInZoomControls = false
                displayZoomControls = false
                setSupportZoom(false)
                cacheMode = WebSettings.LOAD_DEFAULT
                mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                userAgentString = userAgentString + " TartBreadAndroid/1.0"
            }
            if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true)

            CookieManager.getInstance().setAcceptCookie(true)
            CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)

            webChromeClient = object : WebChromeClient() {
                override fun onProgressChanged(view: WebView?, newProgress: Int) {
                    progress = newProgress.coerceIn(0, 100)
                }

                override fun onShowFileChooser(
                    view: WebView?,
                    filePathCallback: ValueCallback<Array<Uri>>?,
                    fileChooserParams: WebChromeClient.FileChooserParams?
                ): Boolean {
                    fileCallback.value?.onReceiveValue(null)
                    fileCallback.value = filePathCallback
                    val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                        if (fileChooserParams?.mode == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE) {
                            putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                        }
                    }
                    return try {
                        fileChooser.launch(Intent.createChooser(intent, context.getString(R.string.choose_file)))
                        true
                    } catch (_: Exception) {
                        fileCallback.value = null
                        filePathCallback?.onReceiveValue(null)
                        false
                    }
                }
            }

            webViewClient = object : WebViewClient() {
                @Suppress("DEPRECATION")
                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                    val uri = request?.url ?: return false
                    val scheme = uri.scheme?.lowercase() ?: return false
                    if (scheme == "http" || scheme == "https") {
                        val host = uri.host?.lowercase().orEmpty()
                        if (isInternalHost(host)) return false
                        openExternal(uri)
                        return true
                    }
                    if (scheme == "intent") {
                        return try {
                            val intent = Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME)
                            intent.addCategory(Intent.CATEGORY_BROWSABLE)
                            context.startActivity(intent)
                            true
                        } catch (_: Exception) {
                            true
                        }
                    }
                    openExternal(uri)
                    return true
                }

                override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                    super.onPageStarted(view, url, favicon)
                    offline = false
                    currentPath = pathOf(url)
                    canGoBack = view?.canGoBack() == true
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    progress = 100
                    showSplash = false
                    currentPath = pathOf(url)
                    canGoBack = view?.canGoBack() == true
                    injectShellStyle(view)
                }

                override fun doUpdateVisitedHistory(view: WebView?, url: String?, isReload: Boolean) {
                    super.doUpdateVisitedHistory(view, url, isReload)
                    currentPath = pathOf(url)
                    canGoBack = view?.canGoBack() == true
                    injectShellStyle(view)
                }

                override fun onReceivedError(
                    view: WebView?,
                    request: WebResourceRequest?,
                    error: WebResourceError?
                ) {
                    super.onReceivedError(view, request, error)
                    if (request?.isForMainFrame == true) {
                        offline = true
                        showSplash = false
                    }
                }
            }

            setDownloadListener { url, userAgent, contentDisposition, mimeType, _ ->
                try {
                    val request = DownloadManager.Request(Uri.parse(url)).apply {
                        addRequestHeader("User-Agent", userAgent)
                        CookieManager.getInstance().getCookie(url)?.let { addRequestHeader("Cookie", it) }
                        setMimeType(mimeType ?: "application/octet-stream")
                        setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                        setDestinationInExternalFilesDir(
                            context,
                            Environment.DIRECTORY_DOWNLOADS,
                            URLUtil.guessFileName(url, contentDisposition, mimeType)
                        )
                    }
                    (context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager).enqueue(request)
                    Toast.makeText(context, context.getString(R.string.download_started), Toast.LENGTH_SHORT).show()
                } catch (_: Exception) {
                    openExternal(Uri.parse(url))
                }
            }
        }
    }

    LaunchedEffect(webView, startUrl) {
        webView.loadUrl(startUrl)
    }

    LaunchedEffect(darkTheme) {
        webView.setBackgroundColor(if (darkTheme) 0xFF1A1B2E.toInt() else 0xFFFDF8F0.toInt())
    }

    BackHandler(enabled = canGoBack) {
        if (webView.canGoBack()) webView.goBack()
    }

    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(MaterialTheme.colorScheme.background)
        ) {
            Box(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
            ) {
                AndroidView(factory = { webView }, modifier = Modifier.fillMaxSize())

                if (!showSplash && progress in 1..99) {
                    LinearProgressIndicator(
                        progress = { progress / 100f },
                        modifier = Modifier
                            .fillMaxWidth()
                            .align(Alignment.TopCenter),
                        color = MaterialTheme.colorScheme.primary,
                        trackColor = MaterialTheme.colorScheme.surfaceVariant
                    )
                }

                if (showSplash) {
                    SplashOverlay(modifier = Modifier.matchParentSize())
                }

                if (offline) {
                    OfflineScreen(
                        onRetry = {
                            offline = false
                            webView.reload()
                        },
                        modifier = Modifier.matchParentSize()
                    )
                }
            }

            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)

            NavigationBar(
                modifier = Modifier.height(64.dp),
                containerColor = MaterialTheme.colorScheme.surface,
                contentColor = MaterialTheme.colorScheme.onSurface,
                tonalElevation = 0.dp,
                windowInsets = WindowInsets(0, 0, 0, 0)
            ) {
                val selected = selectedNavIndex(currentPath)
                NAV_ITEMS.forEachIndexed { index, item ->
                    NavigationBarItem(
                        selected = index == selected,
                        onClick = { webView.loadUrl(StoreDefaults.BASE_URL + item.path) },
                        icon = {
                            Icon(
                                painter = painterResource(item.icon),
                                contentDescription = null,
                                modifier = Modifier.size(22.dp)
                            )
                        },
                        label = {
                            Text(
                                text = stringResource(item.label),
                                style = MaterialTheme.typography.labelMedium,
                                maxLines = 1
                            )
                        },
                        alwaysShowLabel = true,
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = MaterialTheme.colorScheme.onSecondaryContainer,
                            selectedTextColor = MaterialTheme.colorScheme.onSurface,
                            indicatorColor = MaterialTheme.colorScheme.secondaryContainer,
                            unselectedIconColor = MaterialTheme.colorScheme.onSurfaceVariant,
                            unselectedTextColor = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    )
                }
            }
        }
    }
}

@Composable
private fun SplashOverlay(modifier: Modifier = Modifier) {
    Box(
        modifier = modifier.background(MaterialTheme.colorScheme.background),
        contentAlignment = Alignment.Center
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier.padding(32.dp)
        ) {
            Icon(
                painter = painterResource(R.drawable.ic_wheat),
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(72.dp)
            )
            Text(
                text = stringResource(R.string.app_name),
                style = MaterialTheme.typography.titleLarge,
                color = MaterialTheme.colorScheme.onBackground
            )
            Text(
                text = stringResource(R.string.splash_tagline),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center
            )
            CircularProgressIndicator(
                color = MaterialTheme.colorScheme.primary,
                strokeWidth = 3.dp,
                modifier = Modifier
                    .padding(top = 10.dp)
                    .size(28.dp)
            )
        }
    }
}

@Composable
private fun OfflineScreen(onRetry: () -> Unit, modifier: Modifier = Modifier) {
    Box(
        modifier = modifier.background(MaterialTheme.colorScheme.background),
        contentAlignment = Alignment.Center
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier.padding(32.dp)
        ) {
            Icon(
                painter = painterResource(R.drawable.ic_wheat),
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(60.dp)
            )
            Text(
                text = stringResource(R.string.offline_title),
                style = MaterialTheme.typography.headlineSmall,
                color = MaterialTheme.colorScheme.onBackground
            )
            Text(
                text = stringResource(R.string.offline_body),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center
            )
            Button(
                onClick = onRetry,
                shape = CircleShape,
                colors = ButtonDefaults.buttonColors(
                    containerColor = MaterialTheme.colorScheme.primary,
                    contentColor = MaterialTheme.colorScheme.onPrimary
                ),
                contentPadding = PaddingValues(horizontal = 28.dp, vertical = 12.dp),
                modifier = Modifier.padding(top = 8.dp)
            ) {
                Text(
                    text = stringResource(R.string.retry),
                    style = MaterialTheme.typography.labelLarge
                )
            }
        }
    }
}
