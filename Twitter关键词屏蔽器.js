// ==UserScript==
// @name         Twitter关键词屏蔽器
// @namespace    http://tampermonkey.net/
// @version      0.6
// @description  屏蔽Twitter/X上包含特定关键词的推文，支持正则表达式，导入导出关键词列表，可展开查看被屏蔽内容，搜索过滤功能
// @author       小橘✨
// @match        https://twitter.com/*
// @match        https://x.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// ==/UserScript==

(function() {
    'use strict';

    // 从存储中获取关键词列表，如果没有则使用空数组
    let blockedKeywords = GM_getValue('blockedKeywords', []);
    let processedKeywords = [];
    let pageVisible = true;
    let blockedCount = 0;
    let blockMode = GM_getValue('blockMode', 'hide'); // 'hide' 或 'collapse'
    let searchFilter = GM_getValue('searchFilter', ' -gmgn -axiom -xxyy -url:t.me'); // 添加搜索过滤条件存储

    // 预处理关键词，创建一个更高效的查找结构
    function preprocessKeywords() {
        processedKeywords = blockedKeywords.map(keyword => {
            // 检查是否是正则表达式格式 (以 / 开头和结尾)
            if (keyword.startsWith('/') && keyword.lastIndexOf('/') > 0) {
                const regexParts = keyword.split('/');
                const pattern = regexParts[1];
                const flags = regexParts[2] || '';
                try {
                    return {
                        type: 'regex',
                        original: keyword,
                        regex: new RegExp(pattern, flags)
                    };
                } catch (e) {
                    console.error('无效的正则表达式:', keyword, e);
                    return {
                        type: 'text',
                        original: keyword,
                        text: keyword.toLowerCase()
                    };
                }
            } else {
                return {
                    type: 'text',
                    original: keyword,
                    text: keyword.toLowerCase()
                };
            }
        });
    }

    // 初始化预处理关键词
    preprocessKeywords();

    // 添加页面可见性检测
    document.addEventListener('visibilitychange', function() {
        pageVisible = document.visibilityState === 'visible';
    });

    // 添加节流函数
    function throttle(func, limit) {
        let lastFunc;
        let lastRan;
        return function() {
            const context = this;
            const args = arguments;
            if (!lastRan) {
                func.apply(context, args);
                lastRan = Date.now();
            } else {
                clearTimeout(lastFunc);
                lastFunc = setTimeout(function() {
                    if ((Date.now() - lastRan) >= limit) {
                        func.apply(context, args);
                        lastRan = Date.now();
                    }
                }, limit - (Date.now() - lastRan));
            }
        };
    }

    // 显示通知函数
    function showNotification(message, isError = false) {
        const notification = document.createElement('div');
        notification.textContent = message;
        notification.style.position = 'fixed';
        notification.style.bottom = '20px';
        notification.style.left = '50%';
        notification.style.transform = 'translateX(-50%)';
        notification.style.backgroundColor = isError ? '#ff4d4d' : '#17bf63';
        notification.style.color = 'white';
        notification.style.padding = '10px 20px';
        notification.style.borderRadius = '5px';
        notification.style.boxShadow = '0 2px 10px rgba(0, 0, 0, 0.2)';
        notification.style.zIndex = '10001';

        document.body.appendChild(notification);

        setTimeout(function() {
            notification.style.opacity = '0';
            notification.style.transition = 'opacity 0.5s';

            setTimeout(function() {
                document.body.removeChild(notification);
            }, 500);
        }, 3000);
    }

    // 添加菜单命令
    GM_registerMenuCommand('管理屏蔽关键词', openKeywordManager);
    GM_registerMenuCommand('设置搜索过滤条件', function() {
        const newFilter = prompt('请输入搜索过滤条件:', searchFilter);
        if (newFilter !== null) {
            searchFilter = newFilter;
            GM_setValue('searchFilter', searchFilter);
            showNotification('搜索过滤条件已更新');
        }
    });

    // 添加页面浮动按钮
    function addFloatingButton() {
        // 检查是否已经添加了按钮
        if (document.getElementById('keyword-manager-btn')) return;

        // 创建浮动按钮
        const floatingButton = document.createElement('button');
        floatingButton.id = 'keyword-manager-btn';
        floatingButton.textContent = '关键词管理';
        floatingButton.style.position = 'fixed';
        floatingButton.style.bottom = '20px';
        floatingButton.style.right = '20px';
        floatingButton.style.backgroundColor = '#1da1f2';
        floatingButton.style.color = 'white';
        floatingButton.style.border = 'none';
        floatingButton.style.borderRadius = '20px';
        floatingButton.style.padding = '10px 15px';
        floatingButton.style.cursor = 'pointer';
        floatingButton.style.fontWeight = 'bold';
        floatingButton.style.fontSize = '14px';
        floatingButton.style.zIndex = '9000';
        floatingButton.style.boxShadow = '0 2px 5px rgba(0, 0, 0, 0.2)';
        floatingButton.title = '打开关键词管理器';

        // 点击事件处理
        floatingButton.onclick = function() {
            openKeywordManager();
        };

        // 添加到页面
        document.body.appendChild(floatingButton);
    }

    // 搜索过滤功能
    // 搜索过滤功能
    function addSearchEnhancement() {
        // 检查是否在搜索页面
        if (!window.location.pathname.includes('/search')) return;

        // 检查是否已经添加了按钮
        if (document.getElementById('enhance-search-btn')) return;

        // 创建搜索过滤按钮
        const enhanceButton = document.createElement('button');
        enhanceButton.id = 'enhance-search-btn';
        enhanceButton.textContent = '过滤搜索';
        enhanceButton.style.backgroundColor = '#1da1f2';
        enhanceButton.style.color = 'white';
        enhanceButton.style.border = 'none';
        enhanceButton.style.borderRadius = '20px';
        enhanceButton.style.padding = '8px 16px';
        enhanceButton.style.cursor = 'pointer';
        enhanceButton.style.fontWeight = 'bold';
        enhanceButton.style.fontSize = '14px';
        enhanceButton.style.position = 'fixed';
        enhanceButton.style.top = '70px';
        enhanceButton.style.right = '20px';
        enhanceButton.style.zIndex = '9000';
        enhanceButton.style.boxShadow = '0 2px 5px rgba(0, 0, 0, 0.2)';
        enhanceButton.title = '点击添加过滤条件: ' + searchFilter;

        // 点击事件处理
        enhanceButton.onclick = function() {
            // 获取当前URL
            const currentUrl = new URL(window.location.href);
            // 获取当前搜索查询
            const searchQuery = currentUrl.searchParams.get('q') || '';

            // 检查是否已经包含过滤条件
            if (!searchQuery.includes(searchFilter)) {
                // 添加过滤条件
                const newQuery = searchQuery + searchFilter;
                // 更新搜索参数
                currentUrl.searchParams.set('q', newQuery);
                // 跳转到新URL
                window.location.href = currentUrl.toString();

                // 显示通知
                showNotification('已添加搜索过滤条件');
            } else {
                showNotification('已包含过滤条件');
            }
        };

        // 添加到页面
        document.body.appendChild(enhanceButton);

        // 创建中文搜索按钮
        const chineseSearchButton = document.createElement('button');
        chineseSearchButton.id = 'chinese-search-btn';
        chineseSearchButton.textContent = '中文搜索';
        chineseSearchButton.style.backgroundColor = '#17bf63';
        chineseSearchButton.style.color = 'white';
        chineseSearchButton.style.border = 'none';
        chineseSearchButton.style.borderRadius = '20px';
        chineseSearchButton.style.padding = '8px 16px';
        chineseSearchButton.style.cursor = 'pointer';
        chineseSearchButton.style.fontWeight = 'bold';
        chineseSearchButton.style.fontSize = '14px';
        chineseSearchButton.style.position = 'fixed';
        chineseSearchButton.style.top = '110px'; // 放置在搜索过滤按钮下方
        chineseSearchButton.style.right = '20px';
        chineseSearchButton.style.zIndex = '9000';
        chineseSearchButton.style.boxShadow = '0 2px 5px rgba(0, 0, 0, 0.2)';
        chineseSearchButton.title = '点击添加中文过滤条件: lang:zh';

        // 中文搜索按钮点击事件处理
        chineseSearchButton.onclick = function() {
            // 获取当前URL
            const currentUrl = new URL(window.location.href);
            // 获取当前搜索查询
            const searchQuery = currentUrl.searchParams.get('q') || '';
            const chineseFilter = ' lang:zh';

            // 检查是否已经包含中文过滤条件
            if (!searchQuery.includes('lang:zh')) {
                // 添加中文过滤条件
                const newQuery = searchQuery + chineseFilter;
                // 更新搜索参数
                currentUrl.searchParams.set('q', newQuery);
                // 跳转到新URL
                window.location.href = currentUrl.toString();

                // 显示通知
                showNotification('已添加中文搜索过滤条件');
            } else {
                showNotification('已包含中文过滤条件');
            }
        };

        // 添加中文搜索按钮到页面
        document.body.appendChild(chineseSearchButton);
    }

    // 关键词管理器
    function openKeywordManager() {
        // 创建对话框
        const dialog = document.createElement('div');
        dialog.style.position = 'fixed';
        dialog.style.top = '50%';
        dialog.style.left = '50%';
        dialog.style.transform = 'translate(-50%, -50%)';
        dialog.style.backgroundColor = '#fff';
        dialog.style.padding = '20px';
        dialog.style.borderRadius = '10px';
        dialog.style.boxShadow = '0 0 10px rgba(0, 0, 0, 0.5)';
        dialog.style.zIndex = '10000';
        dialog.style.width = '400px';
        dialog.style.maxHeight = '80vh';
        dialog.style.overflow = 'auto';
        dialog.style.color = '#000';

        // 标题
        const title = document.createElement('h2');
        title.textContent = '关键词屏蔽管理';
        title.style.marginTop = '0';
        dialog.appendChild(title);

        // 当前关键词列表
        const keywordList = document.createElement('div');
        keywordList.style.marginBottom = '20px';
        keywordList.style.maxHeight = '200px';
        keywordList.style.overflow = 'auto';
        keywordList.style.border = '1px solid #ccc';
        keywordList.style.padding = '10px';
        keywordList.style.borderRadius = '5px';
        dialog.appendChild(keywordList);

        // 更新关键词列表显示
        function updateKeywordList() {
            keywordList.innerHTML = '';
            if (blockedKeywords.length === 0) {
                const emptyMsg = document.createElement('p');
                emptyMsg.textContent = '暂无屏蔽关键词';
                emptyMsg.style.margin = '5px 0';
                keywordList.appendChild(emptyMsg);
            } else {
                blockedKeywords.forEach((keyword, index) => {
                    const keywordItem = document.createElement('div');
                    keywordItem.style.display = 'flex';
                    keywordItem.style.justifyContent = 'space-between';
                    keywordItem.style.alignItems = 'center';
                    keywordItem.style.margin = '5px 0';
                    keywordItem.style.padding = '5px';
                    keywordItem.style.borderBottom = '1px solid #eee';

                    const keywordText = document.createElement('span');
                    keywordText.textContent = keyword;
                    // 为正则表达式添加特殊样式
                    if (keyword.startsWith('/') && keyword.lastIndexOf('/') > 0) {
                        keywordText.style.fontFamily = 'monospace';
                        keywordText.style.color = '#794bc4';
                    }
                    keywordItem.appendChild(keywordText);

                    const deleteBtn = document.createElement('button');
                    deleteBtn.textContent = '删除';
                    deleteBtn.style.backgroundColor = '#ff4d4d';
                    deleteBtn.style.color = 'white';
                    deleteBtn.style.border = 'none';
                    deleteBtn.style.borderRadius = '3px';
                    deleteBtn.style.padding = '3px 8px';
                    deleteBtn.style.cursor = 'pointer';
                    deleteBtn.onclick = function() {
                        blockedKeywords.splice(index, 1);
                        GM_setValue('blockedKeywords', blockedKeywords);
                        preprocessKeywords();
                        updateKeywordList();
                    };
                    keywordItem.appendChild(deleteBtn);

                    keywordList.appendChild(keywordItem);
                });
            }
        }

        // 初始更新关键词列表
        updateKeywordList();

        // 添加关键词输入框
        const inputContainer = document.createElement('div');
        inputContainer.style.display = 'flex';
        inputContainer.style.marginBottom = '20px';
        dialog.appendChild(inputContainer);

        // 在添加关键词输入框上方添加正则表达式说明
        const regexHelpContainer = document.createElement('div');
        regexHelpContainer.style.marginBottom = '10px';
        regexHelpContainer.style.fontSize = '12px';
        regexHelpContainer.style.color = '#657786';
        regexHelpContainer.innerHTML = '支持正则表达式: 使用 /pattern/flags 格式<br>例如: /twitter|推特/i 将匹配包含"twitter"或"推特"的内容(不区分大小写)';
        dialog.insertBefore(regexHelpContainer, inputContainer);

        const input = document.createElement('input');
        input.type = 'text';
        input.placeholder = '输入要屏蔽的关键词或正则表达式';
        input.style.flex = '1';
        input.style.padding = '8px';
        input.style.borderRadius = '5px 0 0 5px';
        input.style.border = '1px solid #ccc';
        inputContainer.appendChild(input);

        const addButton = document.createElement('button');
        addButton.textContent = '添加';
        addButton.style.backgroundColor = '#1da1f2';
        addButton.style.color = 'white';
        addButton.style.border = 'none';
        addButton.style.borderRadius = '0 5px 5px 0';
        addButton.style.padding = '8px 15px';
        addButton.style.cursor = 'pointer';
        inputContainer.appendChild(addButton);

        // 添加关键词功能
        function addKeyword() {
            const keyword = input.value.trim();
            if (keyword && !blockedKeywords.includes(keyword)) {
                // 验证正则表达式格式
                if (keyword.startsWith('/') && keyword.lastIndexOf('/') > 0) {
                    const regexParts = keyword.split('/');
                    const pattern = regexParts[1];
                    const flags = regexParts[2] || '';
                    try {
                        // 测试正则表达式是否有效
                        new RegExp(pattern, flags);
                    } catch (e) {
                        showNotification('无效的正则表达式: ' + e.message, true);
                        return;
                    }
                }

                blockedKeywords.push(keyword);
                GM_setValue('blockedKeywords', blockedKeywords);
                preprocessKeywords();
                input.value = '';
                updateKeywordList();

                // 重新检查页面上的推文
                resetCheckedTweets();
                throttledCheckAndHideTweets();
            }
        }

        addButton.onclick = addKeyword;
        input.onkeypress = function(e) {
            if (e.key === 'Enter') {
                addKeyword();
            }
        };

        // 导入导出按钮容器
        const importExportContainer = document.createElement('div');
        importExportContainer.style.display = 'flex';
        importExportContainer.style.justifyContent = 'space-between';
        importExportContainer.style.marginBottom = '20px';
        dialog.appendChild(importExportContainer);

        // 导出按钮
        const exportButton = document.createElement('button');
        exportButton.textContent = '导出关键词';
        exportButton.style.backgroundColor = '#17bf63';
        exportButton.style.color = 'white';
        exportButton.style.border = 'none';
        exportButton.style.borderRadius = '5px';
        exportButton.style.padding = '8px 15px';
        exportButton.style.cursor = 'pointer';
        exportButton.style.flex = '1';
        exportButton.style.marginRight = '10px';
        exportButton.onclick = function() {
            exportKeywords();
        };
        importExportContainer.appendChild(exportButton);

        // 导入按钮
        const importButton = document.createElement('button');
        importButton.textContent = '导入关键词';
        importButton.style.backgroundColor = '#794bc4';
        importButton.style.color = 'white';
        importButton.style.border = 'none';
        importButton.style.borderRadius = '5px';
        importButton.style.padding = '8px 15px';
        importButton.style.cursor = 'pointer';
        importButton.style.flex = '1';
        importButton.onclick = function() {
            importKeywords();
        };
        importExportContainer.appendChild(importButton);

        // 屏蔽模式选择
        const blockModeContainer = document.createElement('div');
        blockModeContainer.style.marginBottom = '20px';
        dialog.appendChild(blockModeContainer);

        const blockModeLabel = document.createElement('div');
        blockModeLabel.textContent = '屏蔽模式:';
        blockModeLabel.style.marginBottom = '5px';
        blockModeContainer.appendChild(blockModeLabel);

        const blockModeRadioContainer = document.createElement('div');
        blockModeRadioContainer.style.display = 'flex';
        blockModeRadioContainer.style.gap = '15px';
        blockModeContainer.appendChild(blockModeRadioContainer);

        // 完全隐藏选项
        const hideOption = document.createElement('div');
        hideOption.style.display = 'flex';
        hideOption.style.alignItems = 'center';
        blockModeRadioContainer.appendChild(hideOption);

        const hideRadio = document.createElement('input');
        hideRadio.type = 'radio';
        hideRadio.name = 'blockMode';
        hideRadio.value = 'hide';
        hideRadio.id = 'blockModeHide';
        hideRadio.checked = blockMode === 'hide';
        hideRadio.style.marginRight = '5px';
        hideOption.appendChild(hideRadio);

        const hideLabel = document.createElement('label');
        hideLabel.htmlFor = 'blockModeHide';
        hideLabel.textContent = '完全隐藏';
        hideOption.appendChild(hideLabel);

        // 折叠显示选项
        const collapseOption = document.createElement('div');
        collapseOption.style.display = 'flex';
        collapseOption.style.alignItems = 'center';
        blockModeRadioContainer.appendChild(collapseOption);

        const collapseRadio = document.createElement('input');
        collapseRadio.type = 'radio';
        collapseRadio.name = 'blockMode';
        collapseRadio.value = 'collapse';
        collapseRadio.id = 'blockModeCollapse';
        collapseRadio.checked = blockMode === 'collapse';
        collapseRadio.style.marginRight = '5px';
        collapseOption.appendChild(collapseRadio);

        const collapseLabel = document.createElement('label');
        collapseLabel.htmlFor = 'blockModeCollapse';
        collapseLabel.textContent = '折叠显示（可展开）';
        collapseOption.appendChild(collapseLabel);

        // 添加模式变更事件
        hideRadio.onchange = collapseRadio.onchange = function() {
            if (hideRadio.checked) {
                blockMode = 'hide';
            } else {
                blockMode = 'collapse';
            }
            GM_setValue('blockMode', blockMode);

            // 重新检查页面上的推文
            resetCheckedTweets();
            throttledCheckAndHideTweets();
        };

        // 统计信息
        const statsContainer = document.createElement('div');
        statsContainer.style.marginBottom = '20px';
        statsContainer.style.padding = '10px';
        statsContainer.style.backgroundColor = '#f8f8f8';
        statsContainer.style.borderRadius = '5px';
        statsContainer.style.textAlign = 'center';
        statsContainer.textContent = `本次会话已屏蔽 ${blockedCount} 条推文`;
        dialog.appendChild(statsContainer);

        // 导出关键词功能
        function exportKeywords() {
            const dataStr = JSON.stringify(blockedKeywords, null, 2);
            const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);

            const exportFileDefaultName = 'twitter_blocked_keywords.json';

            const linkElement = document.createElement('a');
            linkElement.setAttribute('href', dataUri);
            linkElement.setAttribute('download', exportFileDefaultName);
            linkElement.style.display = 'none';

            document.body.appendChild(linkElement);
            linkElement.click();
            document.body.removeChild(linkElement);

            // 显示成功消息
            showNotification('关键词导出成功！');
        }

        // 导入关键词功能
        function importKeywords() {
            const fileInput = document.createElement('input');
            fileInput.type = 'file';
            fileInput.accept = '.json';
            fileInput.style.display = 'none';

            fileInput.onchange = function(e) {
                const file = e.target.files[0];
                if (!file) return;

                const reader = new FileReader();
                reader.onload = function(e) {
                    try {
                        const importedKeywords = JSON.parse(e.target.result);

                        if (Array.isArray(importedKeywords)) {
                            // 合并关键词，去除重复项
                            const newKeywords = [...new Set([...blockedKeywords, ...importedKeywords])];
                            blockedKeywords = newKeywords;
                            GM_setValue('blockedKeywords', blockedKeywords);
                            preprocessKeywords();
                            updateKeywordList();

                            // 更新统计信息
                            statsContainer.textContent = `本次会话已屏蔽 ${blockedCount} 条推文`;

                            // 重新检查页面上的推文
                            resetCheckedTweets();
                            throttledCheckAndHideTweets();

                            showNotification(`成功导入 ${importedKeywords.length} 个关键词！`);
                        } else {
                            showNotification('导入失败：文件格式不正确', true);
                        }
                    } catch (error) {
                        showNotification('导入失败：' + error.message, true);
                    }
                };
                reader.readAsText(file);
            };

            document.body.appendChild(fileInput);
            fileInput.click();
            document.body.removeChild(fileInput);
        }

        // 关闭按钮
        const closeButton = document.createElement('button');
        closeButton.textContent = '关闭';
        closeButton.style.backgroundColor = '#657786';
        closeButton.style.color = 'white';
        closeButton.style.border = 'none';
        closeButton.style.borderRadius = '5px';
        closeButton.style.padding = '8px 15px';
        closeButton.style.cursor = 'pointer';
        closeButton.style.marginRight = '10px';
        closeButton.onclick = function() {
            document.body.removeChild(dialog);
            document.body.removeChild(overlay);
        };
        dialog.appendChild(closeButton);

        // 创建背景遮罩
        const overlay = document.createElement('div');
        overlay.style.position = 'fixed';
        overlay.style.top = '0';
        overlay.style.left = '0';
        overlay.style.width = '100%';
        overlay.style.height = '100%';
        overlay.style.backgroundColor = 'rgba(0, 0, 0, 0.5)';
        overlay.style.zIndex = '9999';
        overlay.onclick = function() {
            document.body.removeChild(dialog);
            document.body.removeChild(overlay);
        };

        // 添加到页面
        document.body.appendChild(overlay);
        document.body.appendChild(dialog);
    }

    // 重置已检查的推文标记，用于关键词列表更新后重新检查
    function resetCheckedTweets() {
        const checkedTweets = document.querySelectorAll('[data-keyword-checked]');
        checkedTweets.forEach(tweet => {
            tweet.removeAttribute('data-keyword-checked');
        });
    }

    // 检查并隐藏包含关键词的推文
    function checkAndHideTweets() {
        // 仅在搜索页面执行屏蔽
        if (!window.location.pathname.includes('/search')) {
            return;
        }

        // 如果页面不可见或没有关键词，则跳过检查
        if (!pageVisible || processedKeywords.length === 0) return;

        // 获取所有未检查的推文
        const tweets = document.querySelectorAll('article[data-testid="tweet"]:not([data-keyword-checked])');

        if (tweets.length === 0) return;

        // 遍历推文
        tweets.forEach(tweet => {
            // 标记为已检查
            tweet.setAttribute('data-keyword-checked', 'true');

            // 获取推文文本内容
            const tweetText = tweet.textContent.toLowerCase();

            // 检查是否包含关键词
            let matchedKeyword = null;
            let matchedText = '';

            for (const keyword of processedKeywords) {
                if (keyword.type === 'text') {
                    if (tweetText.includes(keyword.text)) {
                        matchedKeyword = keyword.original;
                        matchedText = keyword.text;
                        break;
                    }
                } else if (keyword.type === 'regex') {
                    if (keyword.regex.test(tweetText)) {
                        matchedKeyword = keyword.original;
                        matchedText = tweetText.match(keyword.regex)[0];
                        break;
                    }
                }
            }

            // 如果包含关键词，则隐藏或折叠推文
            if (matchedKeyword) {
                blockedCount++;

                if (blockMode === 'hide') {
                    // 完全隐藏模式
                    tweet.style.display = 'none';
                } else {
                    // 折叠显示模式
                    // 创建折叠容器
                    const collapseContainer = document.createElement('div');
                    collapseContainer.className = 'keyword-blocked-tweet';
                    collapseContainer.style.padding = '10px';
                    collapseContainer.style.margin = '10px 0';
                    collapseContainer.style.backgroundColor = '#f8f9fa';
                    collapseContainer.style.borderRadius = '10px';
                    collapseContainer.style.border = '1px solid #e1e8ed';

                    // 创建折叠提示
                    const collapseNotice = document.createElement('div');
                    collapseNotice.style.display = 'flex';
                    collapseNotice.style.justifyContent = 'space-between';
                    collapseNotice.style.alignItems = 'center';

                    const noticeText = document.createElement('span');
                    noticeText.textContent = `已屏蔽包含 "${matchedKeyword}" 的推文`;
                    noticeText.style.color = '#657786';
                    collapseNotice.appendChild(noticeText);

                    // 创建展开按钮
                    const expandButton = document.createElement('button');
                    expandButton.textContent = '展开查看';
                    expandButton.style.backgroundColor = '#1da1f2';
                    expandButton.style.color = 'white';
                    expandButton.style.border = 'none';
                    expandButton.style.borderRadius = '15px';
                    expandButton.style.padding = '5px 10px';
                    expandButton.style.cursor = 'pointer';
                    expandButton.style.fontSize = '12px';
                    collapseNotice.appendChild(expandButton);

                    // 添加展开/折叠功能
                    const originalDisplay = tweet.style.display;
                    tweet.style.display = 'none';

                    expandButton.onclick = function() {
                        if (tweet.style.display === 'none') {
                            tweet.style.display = originalDisplay || 'block';
                            expandButton.textContent = '折叠隐藏';
                        } else {
                            tweet.style.display = 'none';
                            expandButton.textContent = '展开查看';
                        }
                    };

                    collapseContainer.appendChild(collapseNotice);

                    // 插入到推文前面
                    tweet.parentNode.insertBefore(collapseContainer, tweet);
                }
            }
        });
    }

    // 使用节流函数包装检查函数，避免频繁执行
    const throttledCheckAndHideTweets = throttle(checkAndHideTweets, 500);

    // 监听页面变化，检查新的推文
    const observer = new MutationObserver(throttledCheckAndHideTweets);
    observer.observe(document.body, { childList: true, subtree: true });

    // 初始检查页面上的推文
    throttledCheckAndHideTweets();

    // 监听URL变化，用于在页面切换时重新检查
    let lastUrl = location.href;
    new MutationObserver(() => {
        const url = location.href;
        if (url !== lastUrl) {
            lastUrl = url;
            resetCheckedTweets();
            throttledCheckAndHideTweets();

            // 检查是否需要添加搜索过滤按钮
            setTimeout(addSearchEnhancement, 1000);
        }
    }).observe(document, { subtree: true, childList: true });

    // 初始化搜索过滤功能
    setTimeout(addSearchEnhancement, 1000);

    // 初始化浮动按钮
    setTimeout(addFloatingButton, 1000);
})();