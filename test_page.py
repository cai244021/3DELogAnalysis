from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page()
    
    # 监听控制台消息
    page.on("console", lambda msg: print(f"CONSOLE: {msg.type}: {msg.text}"))
    
    # 监听页面错误
    page.on("pageerror", lambda err: print(f"PAGE ERROR: {err}"))
    
    try:
        print("正在访问 http://127.0.0.1:3000/")
        page.goto('http://127.0.0.1:3000/', timeout=10000)
        page.wait_for_load_state('networkidle', timeout=10000)
        
        # 截图
        page.screenshot(path='d:\\AI\\3DELogAnalysis\\screenshot.png', full_page=True)
        print("截图已保存到 screenshot.png")
        
        # 获取页面内容
        content = page.content()
        print(f"\n页面内容长度: {len(content)}")
        print(f"\n页面标题: {page.title()}")
        
        # 检查是否有错误信息
        if "error" in content.lower() or "错误" in content:
            print("\n页面中包含错误信息")
            
    except Exception as e:
        print(f"访问失败: {e}")
    
    browser.close()
