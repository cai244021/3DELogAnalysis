import re
import pandas as pd
from openpyxl import Workbook
from openpyxl.styles import Font, Alignment, PatternFill, Border, Side

def parse_ecr_file(file_path):
    """解析ECR文件，提取零件ID、ECR ID和ECR Name"""
    
    results = []
    current_ecr_name = None
    current_ecr_id = None
    
    with open(file_path, 'r', encoding='utf-8') as f:
        for line in f:
            line = line.strip()
            
            # 检测新的ECR开始（businessobject JFECR）
            if line.startswith('businessobject JFECR'):
                # 提取ECR Name
                match = re.search(r'businessobject JFECR\s+(\S+)', line)
                if match:
                    current_ecr_name = match.group(1)
                    current_ecr_id = None  # 重置ECR ID，等待下一行读取
                    
            # 提取ECR ID
            elif line.startswith('id =') and current_ecr_name and not current_ecr_id:
                match = re.search(r'id =\s*(\S+)', line)
                if match:
                    current_ecr_id = match.group(1)
                    
            # 提取零件ID
            elif line.startswith('from[JFRelateItem].to.id =') and current_ecr_name and current_ecr_id:
                match = re.search(r'from\[JFRelateItem\]\.to\.id =\s*(\S+)', line)
                if match:
                    part_id = match.group(1)
                    results.append({
                        '零件ID': part_id,
                        'ECRID': current_ecr_id,
                        'ECRName': current_ecr_name
                    })
    
    return results

def create_excel(data, output_path):
    """创建格式化的Excel文件"""
    
    # 创建DataFrame
    df = pd.DataFrame(data)
    
    # 使用openpyxl创建Excel以获得更好的格式控制
    wb = Workbook()
    ws = wb.active
    ws.title = "ECR零件清单"
    
    # 设置列标题
    headers = ['零件ID', 'ECRID', 'ECRName']
    for col, header in enumerate(headers, 1):
        cell = ws.cell(row=1, column=col, value=header)
        cell.font = Font(bold=True, size=11, color="FFFFFF")
        cell.fill = PatternFill(start_color="4472C4", end_color="4472C4", fill_type="solid")
        cell.alignment = Alignment(horizontal='center', vertical='center')
    
    # 填充数据
    for row_idx, row_data in enumerate(data, 2):
        ws.cell(row=row_idx, column=1, value=row_data['零件ID'])
        ws.cell(row=row_idx, column=2, value=row_data['ECRID'])
        ws.cell(row=row_idx, column=3, value=row_data['ECRName'])
    
    # 设置列宽
    ws.column_dimensions['A'].width = 25  # 零件ID
    ws.column_dimensions['B'].width = 25  # ECRID
    ws.column_dimensions['C'].width = 20  # ECRName
    
    # 设置边框
    thin_border = Border(
        left=Side(style='thin'),
        right=Side(style='thin'),
        top=Side(style='thin'),
        bottom=Side(style='thin')
    )
    
    for row in ws.iter_rows(min_row=1, max_row=len(data)+1, min_col=1, max_col=3):
        for cell in row:
            cell.border = thin_border
            cell.alignment = Alignment(horizontal='left', vertical='center')
    
    # 冻结首行
    ws.freeze_panes = 'A2'
    
    # 保存文件
    wb.save(output_path)
    print(f"✅ Excel文件已生成: {output_path}")
    print(f"📊 共处理 {len(data)} 条记录")
    
    # 统计信息
    ecr_count = len(set(item['ECRName'] for item in data))
    print(f"📋 涉及 {ecr_count} 个ECR")

def main():
    input_file = 'src/ecr.txt'
    output_file = 'ECR零件清单.xlsx'
    
    print("=" * 60)
    print("ECR零件清单生成工具")
    print("=" * 60)
    
    # 解析文件
    print(f"\n📖 正在读取文件: {input_file}")
    data = parse_ecr_file(input_file)
    
    if not data:
        print("❌ 未找到任何数据")
        return
    
    print(f"✅ 成功解析 {len(data)} 条记录")
    
    # 显示前5条示例
    print("\n📋 数据预览（前5条）:")
    print("-" * 80)
    for i, item in enumerate(data[:5], 1):
        print(f"{i}. 零件ID: {item['零件ID']}")
        print(f"   ECRID: {item['ECRID']}")
        print(f"   ECRName: {item['ECRName']}")
        print()
    
    # 生成Excel
    print(f"\n💾 正在生成Excel文件...")
    create_excel(data, output_file)
    
    print("\n" + "=" * 60)
    print("处理完成！")
    print("=" * 60)

if __name__ == '__main__':
    main()
